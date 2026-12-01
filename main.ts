// EMBERFALL — entrypoint (Node 22, standard library only).
//
// This program hands the game in: it copies game/ and screenshots/ from
// beside this file into the output directory and writes dossier.json there,
// the summary the judge reads, built by the vendored make.fun library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Rules this file obeys: it never deletes or empties the output directory
// (the grader runs on a read-only filesystem and a removal fails the run),
// and it never copies a dotfile into the output (a stray .gitkeep under
// screenshots/ or game/ would fail the grader's output-tree check), so both
// copies run through the same skipDotfiles filter.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Skip any path whose last segment starts with '.': .gitkeep files keep
// empty folders alive in git, but they must never reach /output.
function skipDotfiles(src: string): boolean {
  const leaf = src.split('/').pop() ?? '';
  return !leaf.startsWith('.');
}

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true, filter: skipDotfiles });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true, filter: skipDotfiles });
}

// The caps the scorer enforces (reference/gate.json): text_max_bytes shapes
// the dossier text; the rest refuse an entry the scorer would refuse.
// buildDossier throws DossierError on the first refusal it meets; anything
// else is a real bug and propagates.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
