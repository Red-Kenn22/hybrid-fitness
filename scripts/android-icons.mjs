// Render the Android launcher icon sources from public/favicon.svg into assets/
// (consumed by `npx @capacitor/assets generate --android`).
import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

const svg = readFileSync('public/favicon.svg', 'utf8');
// Foreground layer: the mark only (no rounded background), centred in the adaptive-icon safe zone.
const mark = svg.replace(/<rect width="512" height="512"[^>]*\/>/, '');
mkdirSync('assets', { recursive: true });

await sharp(Buffer.from(svg)).resize(1024, 1024).png().toFile('assets/icon-only.png');
const fg = await sharp(Buffer.from(mark)).resize(620, 620).png().toBuffer();
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: fg, gravity: 'center' }])
  .png()
  .toFile('assets/icon-foreground.png');
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#09090b' } }).png().toFile('assets/icon-background.png');
const splashMark = await sharp(Buffer.from(svg)).resize(560, 560).png().toBuffer();
for (const name of ['splash.png', 'splash-dark.png']) {
  await sharp({ create: { width: 2732, height: 2732, channels: 4, background: '#09090b' } })
    .composite([{ input: splashMark, gravity: 'center' }])
    .png()
    .toFile(`assets/${name}`);
}
console.log('Android icon sources written to assets/');
