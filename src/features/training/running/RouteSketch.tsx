/**
 * Route outline drawn from the stored [lat, lng, …] list: no map tiles (so no third-party
 * requests and nothing to cache), just the shape of the run with start and finish dots.
 */
export function RouteSketch({ route, className }: { route: number[]; className?: string }) {
  const pts: [number, number][] = [];
  for (let i = 0; i + 1 < route.length; i += 2) pts.push([route[i]!, route[i + 1]!]);
  if (pts.length < 2) return null;

  // Equirectangular projection is fine at running scale.
  const lat0 = (pts.reduce((s, p) => s + p[0], 0) / pts.length) * (Math.PI / 180);
  const xy = pts.map(([lat, lng]) => [lng * Math.cos(lat0), -lat] as const);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX || 1e-6;
  const h = Math.max(...ys) - minY || 1e-6;
  const size = 100;
  const scale = (size - 10) / Math.max(w, h);
  const ox = (size - w * scale) / 2;
  const oy = (size - h * scale) / 2;
  const P = xy.map(([x, y]) => [ox + (x - minX) * scale, oy + (y - minY) * scale] as const);
  const d = P.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const start = P[0]!;
  const end = P[P.length - 1]!;

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} role="img" aria-label="Route outline">
      <path d={d} fill="none" stroke="var(--chart-1)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={start[0]} cy={start[1]} r={3} fill="var(--accent)" stroke="var(--surface)" strokeWidth={1.2} />
      <circle cx={end[0]} cy={end[1]} r={3} fill="var(--danger)" stroke="var(--surface)" strokeWidth={1.2} />
    </svg>
  );
}
