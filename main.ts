// Lantern Labyrinth hand-in program (Node 22, standard library only).
// Copies game/ and the screenshot images beside this file into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json with the vendored make.fun library. Deterministic: two runs
// over the same inputs write byte-identical output.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });

const shotsOut = join(out, 'screenshots');
mkdirSync(shotsOut, { recursive: true });
const shotsIn = join(here, 'screenshots');
if (existsSync(shotsIn)) {
  for (const name of readdirSync(shotsIn).sort()) {
    if (name.startsWith('.')) continue; // placeholders such as .gitkeep stay home
    if (!/\.(png|jpe?g)$/i.test(name)) continue;
    cpSync(join(shotsIn, name), join(shotsOut, name));
  }
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('dossier.json written to', out);
