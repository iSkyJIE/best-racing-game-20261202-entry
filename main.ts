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
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
  // leak into the bundle.
  if (existsSync(path)) rmSync(path, { recursive: true, force: true });
  mkdirSync(path, { recursive: true });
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
  console.log(`bundle written to ${bundleDir}`);
}

main();
