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

/** Running average round a loop. Three passes come close to a Gaussian. */
export function blurLoop(values: Float32Array, reach: number, passes = 3): void {
  const n = values.length;
  const r = Math.min(Math.round(reach), (n - 1) >> 1);
  if (r < 1) return;
  const source = new Float32Array(n);
  for (let p = 0; p < passes; p++) {
    source.set(values);
    let sum = 0;
    for (let d = -r; d <= r; d++) sum += source[(d + n) % n];
    for (let i = 0; i < n; i++) {
      values[i] = sum / (2 * r + 1);
      sum += source[(i + r + 1) % n] - source[(i - r + n) % n];
    }
  }
}

/**
 * Respace an evenly spaced loop so that equal steps take equal time for a
 * hand: closer together in curves, further apart on straights and lifts.
 * `cornering` rounds the very sharpest turns. Otherwise the shape stays the same.
 */
export function paceLoop(
  points: PenPoint[],
  n: number,
  { curveSlowing, liftedSpeed, cornering }: { curveSlowing: number; liftedSpeed: number; cornering: number },
): PenPoint[] {
  const m = points.length;
  const at = (i: number) => points[((i % m) + m) % m];
  const ys = points.filter((p) => !p.up).map((p) => p.y);
  // About the radius of a small letter's bowl.
  const bowl = (Math.max(...ys) - Math.min(...ys)) * 0.17;
  let length = 0;
  for (let i = 0; i < m; i++) length += Math.hypot(at(i + 1).x - at(i).x, at(i + 1).y - at(i).y);
  const gap = length / m;
  const reach = Math.max(1, Math.round((bowl * 0.2) / gap));

  const time = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const [a, b, c] = [at(i - reach), at(i), at(i + reach)];
    const [ux, uy, vx, vy] = [b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y];
    const angle = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
    // Hands follow roughly a cube-root law: speed falls with curvature^(1/3).
    const slowing = 1 + curveSlowing * Math.cbrt((angle / (reach * gap)) * bowl);
    time[i] = b.up ? slowing / liftedSpeed : slowing;
  }
  blurLoop(time, reach);

  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const up: boolean[] = [];
  const total = time.reduce((sum, t) => sum + t, 0);
  let [j, passed] = [0, 0];
  for (let i = 0; i < n; i++) {
    const goal = (total * i) / n;
    while (j < m - 1 && passed + time[j] <= goal) passed += time[j++];
    const [a, b] = [at(j), at(j + 1)];
    const f = Math.min(1, (goal - passed) / time[j]);
    x[i] = a.x + (b.x - a.x) * f;
    y[i] = a.y + (b.y - a.y) * f;
    up.push(!!b.up);
  }
  blurLoop(x, cornering);
  blurLoop(y, cornering);
  return up.map((lifted, i) => ({ x: x[i], y: y[i], up: lifted }));
}

/** The longest stretch of the loop with the pen lifted. */
export function longestLift(points: PenPoint[]): { start: number; length: number } {
  const n = points.length;
  let best = { start: 0, length: 0 };
  let length = 0;
  // Twice round, so a lift that crosses the end of the loop is seen whole.
  for (let i = 0; i < n * 2; i++) {
    length = points[i % n].up ? Math.min(length + 1, n) : 0;
    if (length > best.length) best = { start: (i - length + 1) % n, length };
  }
  return best;
}
