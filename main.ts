// Ember Coast Grand Prix — the hand-in program (Node 22, standard library
// only). It copies game/ and screenshots/ from beside this file into the
// output directory and writes output/dossier.json with the kit's vendored
// dossier library, the same library the gate uses to rebuild it. Outside the
// grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: the text budget shapes the dossier's bytes, the
// rest refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; more than 993 entries in game/ or 48 MiB of game files;
// a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
// The grader runs this program more than once into the same /output (a
// determinism check), and cpSync copies /bot's read-only modes, so a previous
// run leaves 0444 files under 0555 directories: a second run cannot overwrite
// them (EACCES, exit 1). Clear our own subdirectories first, making them
// writable before removing them — unlinking inside a 0555 directory fails too.
// Removing entries inside /output is allowed; /output itself is never touched.
for (const sub of ['game', 'screenshots']) clearSubdir(join(out, sub));

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${refusalReport(out, caps, err)}`);
  process.exitCode = 1;
}

// The grader reads /output as a user other than this program's, so every file
// left there must be mode 0644 and every directory 0755, whatever the umask
// is: cpSync copies /bot's read-only modes and writeFileSync follows the
// umask, so neither guarantees it. Set them explicitly, and never chmod
// /output itself: the grader forbids that.
if (process.exitCode !== 1) fixModes(out);

/** Remove one of our own output subdirectories, making its directories writable first. */
function clearSubdir(p: string): void {
  if (!existsSync(p)) return;
  const stack = [p];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    chmodSync(dir, 0o755);
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) stack.push(join(dir, e.name));
    }
  }
  rmSync(p, { recursive: true, force: true });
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

// Every reason buildDossier would refuse this entry, one line each, so a
// local run shows all of them instead of only the first the library stops
// at. It reads only directory listings and each screenshot's first 8 bytes.
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  const isDir = (p: string): boolean => {
    try {
      return lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  };
  const walk = (root: string): string[] => {
    const files: string[] = [];
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      let entries;
      try {
        entries = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${rel === '' ? root : join(root, rel)} cannot be read`);
        continue;
      }
      for (const e of entries) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        if (e.isDirectory()) stack.push(path);
        else if (e.isFile()) files.push(path);
        else found.push(`dossier: game/${path} is a symbolic link or special file`);
      }
    }
    return files;
  };
  if (!isDir(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    const files = walk(gameDir);
    if (files.length + 1 > (caps.game_max_files ?? Infinity)) {
      found.push(`dossier cap: game/ has ${files.length + 1} entries (max ${caps.game_max_files})`);
    }
    let total = 0;
    for (const f of files) total += lstatSync(join(gameDir, f)).size;
    if (total > (caps.game_max_bytes ?? Infinity)) {
      found.push(`dossier cap: game/'s files come to ${total} bytes (max ${caps.game_max_bytes})`);
    }
    const index = files.find((f) => f === 'index.html');
    if (index === undefined) found.push('dossier: game/index.html is missing');
    else if (lstatSync(join(gameDir, index)).size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
    }
    for (const f of files) {
      if (Buffer.byteLength(f) > GAME_PATH_MAX_BYTES) found.push(`dossier cap: game/${f} is a path over ${GAME_PATH_MAX_BYTES} bytes`);
    }
  }
  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > (caps.screenshots?.max ?? 4)) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${caps.screenshots?.max})`);
    }
    for (const name of shots) {
      const path = join(shotsDir, name);
      const size = lstatSync(path).size;
      if (size > (caps.screenshots?.max_bytes ?? 262144)) {
        found.push(`dossier cap: screenshots/${name} is ${size} bytes (max ${caps.screenshots?.max_bytes})`);
      }
      const head = readFileSync(path, { flag: 'r' }).subarray(0, 8);
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  if (found.length === 0) return err.message;
  return [`buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`, ...found.map((line) => `  ${line}`), `(buildDossier stopped at the first it met: ${err.message})`].join('\n');
}
