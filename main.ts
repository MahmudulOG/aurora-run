// Aurora Run — a golden-hour flight game (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser
// loads fully offline. The player takes off from a procedural island's runway at
// sunset, threads eight glowing rings around the coast and the ridge, and lands
// back on the strip to finish. Its 3D view is the game's own software projector
// (game/src/render3d.js); the island, the aircraft, the flight model, the ring
// course and the instrument panel each live in their own module under game/src/.
//
// This entrypoint hands the game in: it copies game/ and screenshots/ from beside
// this file to the output directory and writes dossier.json there with the
// vendored make.fun library, exactly as the scorer expects. Outside the grader's
// container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

// One line for the run log: what was handed in, and where it went.
console.log(`Aurora Run handed in: game/ and screenshots/ copied to ${out}, dossier.json written.`);
