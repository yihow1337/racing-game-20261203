// APEX SURGE — make.fun hand-in program (Node 22+, standard library only).
//
// The game itself is game/: static files a desktop browser opens with no build step and no
// network request (game/index.html plus vanilla ES modules and canvas 2D). This program hands
// that game in: it copies game/ and screenshots/ from beside this file into /output and writes
// /output/dossier.json with buildDossier from the kit's vendored library, which is what the
// judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Two runs write the same bytes: it only copies files and writes the dossier the library
// derives from them.

import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

/** The caps best-racing-game-20261202-2000's gate holds the dossier to (RULES.txt, "The gate"). */
const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const repo = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Every file under `dir`, as repo-relative paths with their byte sizes, in directory order. */
function fileSizes(dir: string, prefix = ''): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) found.push(...fileSizes(join(dir, entry.name), path));
    else found.push({ path, bytes: statSync(join(dir, entry.name)).size });
  }
  return found;
}

/** Copies the game and its screenshots into /output, then writes the dossier beside them. */
function handIn(): void {
  mkdirSync(output, { recursive: true });
  cpSync(join(repo, 'game'), join(output, 'game'), { recursive: true });
  cpSync(join(repo, 'screenshots'), join(output, 'screenshots'), { recursive: true });

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(output, GATE_CAPS);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written, buildDossier refused the entry: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  writeFileSync(join(output, 'dossier.json'), dossier);

  const game = fileSizes(join(output, 'game'));
  const shots = fileSizes(join(output, 'screenshots'));
  const gameBytes = game.reduce((sum, f) => sum + f.bytes, 0);
  console.log(`APEX SURGE handed in to ${output}`);
  console.log(`  game/        ${game.length} files, ${gameBytes} bytes`);
  for (const shot of shots) console.log(`  screenshots/ ${shot.path} (${shot.bytes} bytes)`);
  console.log(`  dossier.json ${dossier.length} bytes (cap ${GATE_CAPS.text_max_bytes} bytes of source text)`);
}

handIn();
