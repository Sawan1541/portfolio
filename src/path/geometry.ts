export type Point = { x: number; y: number };

/** A point on the pen's route. `up` means the pen was lifted on the way to it. */
export type PenPoint = Point & { up?: boolean };

/**
 * One entry in the path file: [x, y], or [x, y, 1] if the pen was lifted on the
 * way there. y points down. Any scale and any number of points will do.
 */
export type PathEntry = number[];

/** Resample a closed route to n points, evenly spaced by arc length. */
export function resampleClosed(points: PenPoint[], n: number): PenPoint[] {
  const m = points.length;
  const cum = [0];
  for (let i = 0; i < m; i++) {
    const a = points[i];
    const b = points[(i + 1) % m];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const out: PenPoint[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (cum[m] * i) / n;
    while (j < m - 1 && cum[j + 1] <= s) j++;
    const a = points[j];
    const b = points[(j + 1) % m];
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, up: !!b.up });
  }
  return out;
}

/** Read the path file. The route is a loop: the last point leads to the first. */
export function readPath(entries: PathEntry[], samples: number): PenPoint[] {
  const points: PenPoint[] = entries.map(([x, y, up]) => ({ x, y, up: up === 1 }));
  if (points.length < 3 || points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
    throw new Error('The path file needs at least three [x, y] points.');
  }
  // If the list stops well short of where it began, treat the way back as a lift.
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  const last = points[points.length - 1];
  const gap = Math.hypot(points[0].x - last.x, points[0].y - last.y);
  if (gap > (4 * length) / (points.length - 1)) points[0].up = true;
  return resampleClosed(points, samples);
}

/** Write the path file, one point per line. */
export function writePath(points: PenPoint[]): string {
  const round = (v: number) => Math.round(v * 10) / 10;
  const lines = points.map((p) => JSON.stringify(p.up ? [round(p.x), round(p.y), 1] : [round(p.x), round(p.y)]));
  return `[\n${lines.join(',\n')}\n]\n`;
}
