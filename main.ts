// BotArena hand-in program.
// Copies the playable game and its screenshots into the output folder the
// grader names, then asks the vendored make.fun library to build the
// dossier that describes exactly what was handed in.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? join(here, 'out'));

const pieces = ['game', 'screenshots'] as const;

for (const piece of pieces) {
  const from = join(here, piece);
  if (!existsSync(from)) {
    throw new Error(`BotArena hand-in is missing its ${piece}/ folder`);
  }
}

mkdirSync(outDir, { recursive: true });

for (const piece of pieces) {
  cpSync(join(here, piece), join(outDir, piece), { recursive: true });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});

writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`BotArena handed in to ${outDir}`);
