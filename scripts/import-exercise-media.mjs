#!/usr/bin/env node
/**
 * One-off importer for exercise demo photos from free-exercise-db (Unlicense / public domain):
 * https://github.com/yuhonas/free-exercise-db
 *
 * For every exercise in src/data/exercises.json with a `media` id, downloads the start (0.jpg)
 * and finish (1.jpg) photos into a download directory, then writes resized WebP copies to
 * public/exercises/<media>/{0,1}.webp so they're bundled and precached for offline use.
 *
 * Usage: node scripts/import-exercise-media.mjs <download-dir>
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const downloadDir = process.argv[2];
if (!downloadDir) {
  console.error('Usage: node scripts/import-exercise-media.mjs <download-dir>');
  process.exit(1);
}

const RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';
const exercises = JSON.parse(await readFile(join(root, 'src/data/exercises.json'), 'utf8'));
const mediaIds = [...new Set(exercises.map((e) => e.media).filter(Boolean))];

const exists = (p) => stat(p).then(() => true, () => false);
let downloaded = 0;
let written = 0;
let bytes = 0;

for (const id of mediaIds) {
  if (id.startsWith('Woman_')) continue;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(`Unexpected media id: ${id}`);
  for (const frame of ['0', '1']) {
    const jpg = join(downloadDir, id, `${frame}.jpg`);
    if (!(await exists(jpg))) {
      const res = await fetch(`${RAW}/${encodeURIComponent(id)}/${frame}.jpg`);
      if (!res.ok) throw new Error(`${id}/${frame}.jpg → HTTP ${res.status}`);
      await mkdir(dirname(jpg), { recursive: true });
      await writeFile(jpg, Buffer.from(await res.arrayBuffer()));
      downloaded++;
    }
    const out = join(root, 'public/exercises', id, `${frame}.webp`);
    await mkdir(dirname(out), { recursive: true });
    const info = await sharp(jpg).resize({ width: 480, withoutEnlargement: true }).webp({ quality: 68 }).toFile(out);
    bytes += info.size;
    written++;
  }
}

console.log(`${mediaIds.length} exercises · downloaded ${downloaded} JPGs · wrote ${written} WebPs · ${(bytes / 1024).toFixed(0)} KB total`);
