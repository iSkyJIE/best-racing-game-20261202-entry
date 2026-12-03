// Ember Coast Grand Prix — entrypoint for the make.fun racing-game bounty.
//
// Running this script assembles the submission bundle in one place:
//   1. the playable game (game/)
//   2. the four screenshots (screenshots/)
//   3. dossier.json, the machine-readable description of the game
//
// Usage:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Without MAKEFUN_OUTPUT_DIR the bundle goes to /output. Node 22, standard
// library only, no network access. Run it twice and the two bundles are
// byte-for-byte identical.
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// ---------------------------------------------------------------- locations

// The folder this file lives in is the entry root: it holds game/ and
// screenshots/ next to this script.
const entryRoot = dirname(fileURLToPath(import.meta.url));

// Where the bundle goes: the caller's choice, or the conventional /output.
const bundleDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// ---------------------------------------------------------------- the dossier

// Caps for the dossier builder. These match the dossier format's own
// ceilings, so nothing in the game is cut off: up to 4 MiB of text, up to
// eight screenshots totalling up to 4 MiB.
const dossierCaps = {
  text_max_bytes: 4 * 1024 * 1024,
  screenshots: { max: 8, max_bytes: 4 * 1024 * 1024 },
};

// ---------------------------------------------------------------- assembly

function emptyDir(path: string): void {
  // Start from a clean slate so a stale file from an earlier run can never
  // leak into the bundle. `path` is /output, a mount point owned by root: it
  // cannot be removed, renamed, recreated or chmodded — only the entries
  // inside it may be removed. So clear the entries, never the directory
  // itself.
  mkdirSync(path, { recursive: true });
  for (const e of readdirSync(path, { withFileTypes: true })) {
    const p = join(path, e.name);
    if (e.isDirectory()) {
      // The grader runs this program more than once into the same /output (a
      // determinism check), and cpSync copies /bot's read-only modes, so a previous
      // run leaves 0444 files under 0555 directories: a second run cannot remove
      // them (EACCES, exit 1). Make the directories writable before removing
      // them — unlinking inside a 0555 directory fails too.
      const stack = [p];
      while (stack.length > 0) {
        const dir = stack.pop()!;
        chmodSync(dir, 0o755);
        for (const f of readdirSync(dir, { withFileTypes: true })) {
          if (f.isDirectory()) stack.push(join(dir, f.name));
        }
      }
      rmSync(p, { recursive: true, force: true });
    } else {
      rmSync(p, { force: true });
    }
  }
}

/** Set every file under `dir` to 0644 and every directory to 0755. `dir` itself is never chmodded. */
function fixModes(dir: string): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      fixModes(p);
      chmodSync(p, 0o755);
    } else if (e.isFile()) {
      chmodSync(p, 0o644);
    }
  }
}

function main(): void {
  // Describe the game first: buildDossier reads game/ and screenshots/ out
  // of the entry root and returns the dossier bytes.
  const dossier = buildDossier(entryRoot, dossierCaps);

  emptyDir(bundleDir);

  // Copy the playable game and its screenshots verbatim.
  for (const folder of ['game', 'screenshots']) {
    cpSync(join(entryRoot, folder), join(bundleDir, folder), { recursive: true });
  }

  writeFileSync(join(bundleDir, 'dossier.json'), dossier);

  // The grader reads /output as a user other than this program's, so every file
  // left there must be mode 0644 and every directory 0755, whatever the umask
  // is: cpSync copies /bot's read-only modes and writeFileSync follows the
  // umask, so neither guarantees it. Set them explicitly, and never chmod
  // /output itself: the grader forbids that.
  fixModes(bundleDir);

  console.log(`bundle written to ${bundleDir}`);
}

main();
