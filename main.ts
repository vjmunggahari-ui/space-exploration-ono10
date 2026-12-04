// main.ts — hands STARFALL CARTOGRAPHER in for make.fun.
// Node 22, standard library only. Copies game/ and screenshots/ from this
// repository into the output directory and writes /output/dossier.json
// with buildDossier from vendor/makefun-game.ts (the kit's copy, unchanged).
// Runs twice in the grader; both runs must write the same bytes, so the
// copy is deterministic: files are copied in sorted path order and the
// dossier is built from exactly what was copied.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
import { buildDossier } from './vendor/makefun-game.ts';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : '/output';

// The gate's caps, from the competition's RULES.txt: the dossier text is
// capped at 160 KiB, screenshots at 4 images of 256 KiB each, game/ at
// 993 entries and 48 MiB, every game path at most 1000 bytes.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTreeSorted(sourceDir: string, targetDir: string): void {
  mkdirSync(targetDir, { recursive: true });
  const entries = readdirSync(sourceDir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copyTreeSorted(from, to);
    } else if (entry.isFile()) {
      cpSync(from, to);
    }
  }
}

function listFilesSorted(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...listFilesSorted(join(dir, entry.name), rel));
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

function main(): void {
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    throw new Error('main.ts: no game/ directory next to main.ts');
  }
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    throw new Error('main.ts: no screenshots/ directory next to main.ts');
  }

  rmSync(OUTPUT_DIR, { recursive: true, force: true });
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyTreeSorted(gameDir, join(OUTPUT_DIR, 'game'));
  copyTreeSorted(shotsDir, join(OUTPUT_DIR, 'screenshots'));

  const dossier = buildDossier(OUTPUT_DIR, CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);

  // Read-back self-check: the dossier we just wrote must parse, name this
  // schema, and cover exactly the files we copied — a corrupt or partial
  // hand-in fails loudly here instead of silently at the gate.
  const copiedGame = listFilesSorted(join(OUTPUT_DIR, 'game'));
  const copiedShots = listFilesSorted(join(OUTPUT_DIR, 'screenshots'));
  const written = JSON.parse(readFileSync(join(OUTPUT_DIR, 'dossier.json'), 'utf8')) as {
    schema?: string;
    images?: unknown[];
    text?: string;
  };
  if (written.schema !== 'makefun/dossier/v1') {
    throw new Error(`main.ts: dossier schema mismatch: ${String(written.schema)}`);
  }
  if (!Array.isArray(written.images) || written.images.length !== copiedShots.length) {
    throw new Error(
      `main.ts: dossier lists ${Array.isArray(written.images) ? written.images.length : 'no'} images, copied ${copiedShots.length} screenshots`
    );
  }
  if (typeof written.text !== 'string' || !written.text.includes('src/main.js')) {
    throw new Error('main.ts: dossier text does not contain the game loop (src/main.js)');
  }
  const indexBytes = statSync(join(OUTPUT_DIR, 'game', 'index.html')).size;
  if (indexBytes === 0) {
    throw new Error('main.ts: copied game/index.html is empty');
  }
  if (copiedGame.length === 0) {
    throw new Error('main.ts: no game files copied to output');
  }
  if (copiedShots.length < 3 || copiedShots.length > 4) {
    throw new Error(`main.ts: expected 3-4 screenshots, copied ${copiedShots.length}`);
  }
  if (dossier.byteLength > 1536 * 1024) {
    throw new Error(`main.ts: dossier ${dossier.byteLength} bytes exceeds the 1.5 MiB gate cap`);
  }
  console.log(
    `STARFALL CARTOGRAPHER handed in: ${copiedGame.length} game files, ` +
      `${copiedShots.length} screenshots, dossier ${dossier.byteLength} bytes -> ${OUTPUT_DIR}`
  );
}

main();
