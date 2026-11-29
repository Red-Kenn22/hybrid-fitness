import { addDays, formatUK, todayKey } from '../../engines/dates';
import { PHOTO_POSES } from '../../engines/measurements';
import { processCanvas } from '../../lib/images';
import type { PhotoPose, ProgressPhoto } from '../../types';

/**
 * Demo progress photos: simple drawn silhouettes (never real people) that slim slightly
 * between dates, so the gallery, ghost overlay and compare slider have something to show.
 */
const W = 900;
const H = 1200;

function drawFigure(ctx: CanvasRenderingContext2D, pose: PhotoPose, slim: number, label: string) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#3a3f47');
  bg.addColorStop(0.78, '#2b2f36');
  bg.addColorStop(0.78, '#23262b');
  bg.addColorStop(1, '#1b1d21');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Floor shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(W / 2, H * 0.935, W * 0.2, H * 0.018, 0, 0, Math.PI * 2);
  ctx.fill();

  const cx = W / 2;
  const fill = ctx.createLinearGradient(cx - 200, 0, cx + 200, 0);
  fill.addColorStop(0, '#9aa3ad');
  fill.addColorStop(0.5, '#c4cbd3');
  fill.addColorStop(1, '#8c949e');
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;

  const y = (f: number) => H * f;
  // Head + neck
  ctx.beginPath();
  ctx.ellipse(cx + (pose === 'side' ? 10 : 0), y(0.15), W * 0.068, W * 0.088, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - W * 0.03, y(0.2), W * 0.06, y(0.06));

  if (pose === 'side') {
    // Profile: back edge fairly straight, front edge with chest and a belly that shrinks with `slim`.
    const belly = 70 * slim;
    ctx.beginPath();
    ctx.moveTo(cx - 40, y(0.255));
    ctx.quadraticCurveTo(cx + 70, y(0.27), cx + 75, y(0.34)); // chest
    ctx.quadraticCurveTo(cx + 20 + belly * 0.4, y(0.42), cx + 10 + belly, y(0.48)); // belly
    ctx.quadraticCurveTo(cx + 30, y(0.56), cx + 25, y(0.6));
    ctx.lineTo(cx + 40, y(0.92));
    ctx.lineTo(cx - 25, y(0.92));
    ctx.lineTo(cx - 55, y(0.6));
    ctx.quadraticCurveTo(cx - 95, y(0.55), cx - 70, y(0.46)); // glutes
    ctx.quadraticCurveTo(cx - 55, y(0.38), cx - 70, y(0.3));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Arm
    ctx.beginPath();
    ctx.moveTo(cx - 25, y(0.27));
    ctx.quadraticCurveTo(cx + 15, y(0.4), cx + 5, y(0.56));
    ctx.lineTo(cx - 25, y(0.56));
    ctx.quadraticCurveTo(cx - 25, y(0.4), cx - 55, y(0.29));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    const shoulder = W * 0.19;
    const chest = W * 0.155;
    const waist = W * (0.1 + 0.03 * slim);
    const hip = W * (0.155 + 0.012 * slim);
    ctx.beginPath();
    ctx.moveTo(cx - shoulder, y(0.27));
    ctx.quadraticCurveTo(cx - chest - 5, y(0.33), cx - chest, y(0.37));
    ctx.quadraticCurveTo(cx - waist, y(0.44), cx - waist, y(0.47));
    ctx.quadraticCurveTo(cx - hip - 5, y(0.53), cx - hip, y(0.58));
    ctx.lineTo(cx - hip + 30, y(0.92));
    ctx.lineTo(cx - 18, y(0.92));
    ctx.lineTo(cx, y(0.63));
    ctx.lineTo(cx + 18, y(0.92));
    ctx.lineTo(cx + hip - 30, y(0.92));
    ctx.lineTo(cx + hip, y(0.58));
    ctx.quadraticCurveTo(cx + hip + 5, y(0.53), cx + waist, y(0.47));
    ctx.quadraticCurveTo(cx + waist, y(0.44), cx + chest, y(0.37));
    ctx.quadraticCurveTo(cx + chest + 5, y(0.33), cx + shoulder, y(0.27));
    ctx.quadraticCurveTo(cx, y(0.245), cx - shoulder, y(0.27));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Arms
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * shoulder, y(0.27));
      ctx.quadraticCurveTo(cx + side * (shoulder + 30), y(0.42), cx + side * (shoulder + 22), y(0.57));
      ctx.lineTo(cx + side * (shoulder - 12), y(0.57));
      ctx.quadraticCurveTo(cx + side * (shoulder - 5), y(0.42), cx + side * (shoulder - 30), y(0.32));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.fillText('DEMO', 36, 64);
  ctx.font = '400 30px system-ui, sans-serif';
  ctx.fillText(label, 36, 104);
}

export async function buildDemoPhotos(now: Date = new Date()): Promise<{ photo: ProgressPhoto; image: Blob }[]> {
  const today = todayKey(now);
  const sessions = [
    { daysAgo: 84, slim: 1 },
    { daysAgo: 42, slim: 0.6 },
    { daysAgo: 1, slim: 0.2 },
  ];
  const out: { photo: ProgressPhoto; image: Blob }[] = [];
  for (const s of sessions) {
    const date = addDays(today, -s.daysAgo);
    for (const [i, { id: pose, label }] of PHOTO_POSES.entries()) {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      if (!ctx) return [];
      drawFigure(ctx, pose, s.slim, `${label} · ${formatUK(date)}`);
      const p = await processCanvas(c);
      const takenAt = now.getTime() - s.daysAgo * 86_400_000 + i * 60_000;
      out.push({
        photo: { id: `seed_photo_${s.daysAgo}_${pose}`, date, pose, takenAt, width: p.width, height: p.height, thumb: p.thumb, source: 'camera', updatedAt: takenAt },
        image: p.image,
      });
    }
  }
  return out;
}
