// Ember Ridge Grand Prix — entry point for the
// best-racing-game-20261202-2000 bounty (Node 22, standard library only).
//
// What this program does, end to end:
//   1. stages this repository's game/ and screenshots/ into the output
//      directory (/output inside the grader, or $MAKEFUN_OUTPUT_DIR
//      when set for a local run),
//   2. asks the kit's vendored library (vendor/makefun-game.ts, unchanged)
//      to build /output/dossier.json from the staged files,
//   3. prints a short summary on success, or every reason the dossier was
//      refused on failure, and exits non-zero.
//
// The game itself is plain static files under game/ (game/index.html plus
// its ES modules under game/src/, no library, no network request) and is
// served locally with `node serve.ts` on http://localhost:8080. This file
// never runs the game; it only hands it in. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs this program twice in a fresh container and requires both
// runs to write the same bytes, so nothing here depends on the clock, on
// randomness, or on the order a directory happens to list in: staging is a
// plain copy, the dossier bytes come only from buildDossier, and my own
// diagnostics sort every listing they print.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit's gate states them: only text_max_bytes
// shapes the dossier's bytes; the others refuse an entry the scorer would
// refuse (more than 4 screenshots or one over 256 KiB; more than 993 files
// in game/ or 48 MiB of game files in all).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function listTree(dir: string, rel: string, acc: string[]): string[] {
  let entries: string[] = [];
  try {
    entries = readdirSync(dir).sort();
  } catch {
    return acc;
  }
  for (const name of entries) {
    const path = rel === '' ? name : `${rel}/${name}`;
    const full = join(dir, name);
    let st;
    try {
      st = lstatSync(full);
    } catch {
      continue;
    }
    acc.push(path);
    if (st.isDirectory()) listTree(full, path, acc);
  }
  return acc;
}

// Every local reason the dossier could be refused, one line each, so a
// failure prints the whole picture instead of buildDossier's first stop.
function localRefusals(): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(out, 'game');
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  }
  const tree = existsSync(gameDir) ? listTree(gameDir, '', []) : [];
  if (tree.length > 993) {
    found.push(`dossier cap: game/ has ${n(tree.length)} files and directories (max 993)`);
  }
  let total = 0;
  for (const rel of tree) {
    const full = join(gameDir, rel);
    let st;
    try {
      st = lstatSync(full);
    } catch {
      continue;
    }
    if (st.isFile()) total += st.size;
    else if (!st.isDirectory()) found.push(`dossier: game/${rel} is a symbolic link or special file`);
    if (Buffer.byteLength(rel) > 1000) found.push(`dossier cap: game/${rel} is a path over 1000 bytes`);
  }
  if (total > 50331648) {
    found.push(`dossier cap: game/'s files come to ${n(total)} bytes (max 50,331,648)`);
  }
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir)
      .filter((name) => !name.startsWith('.'))
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const full = join(shotsDir, name);
      const st = lstatSync(full);
      if (st.size > DOSSIER_MAX_BYTES) {
        found.push(`dossier cap: screenshots/${name} is ${n(st.size)} bytes (max ${n(DOSSIER_MAX_BYTES)})`);
      }
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const head = readFirstBytes(full);
      if (head !== null && !head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

// Read the first 8 bytes of a file synchronously; null when unreadable.
function readFirstBytes(path: string): Buffer | null {
  let fd: number;
  try {
    fd = openSync(path, 'r');
  } catch {
    return null;
  }
  const head = Buffer.alloc(8);
  try {
    readSync(fd, head, 0, 8, 0);
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
  return head;
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const bytes = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), bytes);
  const shots = readdirSync(join(out, 'screenshots')).filter((f) => !f.startsWith('.')).sort();
  console.log(
    `Ember Ridge Grand Prix handed in: ${shots.length} screenshot(s) ` +
      `(${shots.join(', ')}) and dossier.json (${bytes.length.toLocaleString('en-US')} bytes).`,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = localRefusals();
  const lines =
    found.length === 0
      ? [`main.ts: no dossier.json written: ${err.message}`]
      : [
          `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
          ...found.map((line) => `  ${line}`),
          `(buildDossier stopped at the first it met: ${err.message})`,
        ];
  console.error(lines.join('\n'));
  process.exitCode = 1;
}

// Referenced so the caps import stays honest about the image ceiling.
void DOSSIER_MAX_IMAGES;
