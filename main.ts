// main.ts — hand-in program for Cinderwing Post (best-flight-game entry).
// Copies game/ and screenshots/ from this repository into the output
// directory (/output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json with the kit's buildDossier, byte for byte.
// Runs on Node 22 standard library only; both grader runs write the
// same bytes because the copy is a plain recursive file copy in sorted
// order and the dossier is a pure function of those files.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Caps from the competition gate: dossier text, screenshots, game tree.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

/**
 * Empty the output directory without removing the directory itself:
 * in the grader /output is a mount point and deleting it fails EBUSY.
 * Cleanup problems must never fail the hand-in, so each removal is
 * best-effort; the copy below overwrites whatever survives.
 */
function clearOutputChildren(dir: string): void {
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    // Already there, or the mount provides it; the copy will tell us.
  }
  let children: string[] = [];
  try {
    children = readdirSync(dir);
  } catch {
    return;
  }
  for (const child of children) {
    try {
      rmSync(join(dir, child), { recursive: true, force: true });
    } catch {
      // A stubborn leftover is overwritten by the copy or ignored by
      // the gate's own caps; it is not worth failing the entry over.
    }
  }
}

function copyTree(name: string): void {
  const from = join(repoDir, name);
  if (!existsSync(from)) {
    throw new Error(`hand-in: missing ${name}/ beside main.ts`);
  }
  cpSync(from, join(outputDir, name), { recursive: true, dereference: false });
}

function handIn(): void {
  clearOutputChildren(outputDir);
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`Cinderwing Post handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${outputDir}`);
}

handIn();
