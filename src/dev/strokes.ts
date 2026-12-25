import { resampleClosed, type PenPoint, type Point } from '../path/geometry';

export const SAVED_POINTS = 2048;
const SAVED_WIDTH = 1500;

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** Evenly respace an open stroke, keeping both ends. */
function respace(stroke: Point[], gap: number): Point[] {
  const cum = [0];
  for (let i = 1; i < stroke.length; i++) cum.push(cum[i - 1] + distance(stroke[i - 1], stroke[i]));
  const total = cum[cum.length - 1];
  // A dot, as over an i, still needs a little length to be drawn.
  if (total < 1) return [stroke[0], { x: stroke[0].x + 1, y: stroke[0].y }];
  const n = Math.max(2, Math.ceil(total / gap));
  const out: Point[] = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const s = (total * i) / n;
    while (j < stroke.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const [a, b] = [stroke[j], stroke[j + 1]];
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

/** Light Gaussian blur along the stroke. It narrows near the ends to hold them still. */
function smooth(points: Point[], sigma: number): Point[] {
  const reach = Math.ceil(sigma * 2.5);
  return points.map((_, i) => {
    const r = Math.min(reach, i, points.length - 1 - i);
    let [x, y, sum] = [0, 0, 0];
    for (let d = -r; d <= r; d++) {
      const w = Math.exp(-(d * d) / (2 * sigma * sigma));
      x += points[i + d].x * w;
      y += points[i + d].y * w;
      sum += w;
    }
    return { x: x / sum, y: y / sum };
  });
}

function curve(a: Point, b: Point, c: Point, d: Point): PenPoint[] {
  return Array.from({ length: 48 }, (_, i) => {
    const t = (i + 1) / 48;
    const u = 1 - t;
    const mix = (k: 'x' | 'y') =>
      u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
    return { x: mix('x'), y: mix('y'), up: true };
  });
}

/** Lift from the end of one stroke to the start of the next, keeping the pen's flow. */
function lift(from: Point[], to: Point[]): PenPoint[] {
  const a = from[from.length - 1];
  const d = to[0];
  const reach = distance(a, d) * 0.35;
  const push = (p: Point, q: Point): Point => {
    const l = distance(p, q) || 1;
    return { x: ((q.x - p.x) / l) * reach, y: ((q.y - p.y) / l) * reach };
  };
  const out = push(from[Math.max(0, from.length - 5)], a);
  const into = push(d, to[Math.min(4, to.length - 1)]);
  return curve(a, { x: a.x + out.x, y: a.y + out.y }, { x: d.x - into.x, y: d.y - into.y }, d);
}

/**
 * Turn drawn strokes into one closed, evenly spaced pen route. Gaps between
 * strokes, and the way back under the name to the start, become pen-up moves.
 */
export function strokesToRoute(strokes: Point[][]): PenPoint[] {
  const all = strokes.flat();
  const ys = all.map((p) => p.y);
  const xs = all.map((p) => p.x);
  const bottom = Math.max(...ys);
  const height = Math.max(bottom - Math.min(...ys), 1);
  const width = Math.max(...xs) - Math.min(...xs);

  // 1px spacing, blurred by about 1% of the drawing's height.
  const sigma = Math.min(5, Math.max(1.5, height * 0.012));
  const lines = strokes.map((s) => smooth(respace(s, 1), sigma));

  const route: PenPoint[] = [...lines[0]];
  for (let i = 1; i < lines.length; i++) route.push(...lift(lines[i - 1], lines[i]), ...lines[i].slice(1));

  const end = route[route.length - 1];
  const start = route[0];
  const low = bottom + height * 0.6;
  const back =
    distance(end, start) < height * 0.2
      ? lift(lines[lines.length - 1], lines[0])
      : curve(end, { x: end.x + width * 0.05, y: low }, { x: start.x - width * 0.05, y: low }, start);
  // The loop closes on the first point, so mark that last short hop as lifted too.
  route.push(...back.slice(0, -1));
  route[0] = { ...start, up: true };
  return resampleClosed(route, SAVED_POINTS);
}

/** Move the route to the origin at the size the path file uses. */
export function normalise(route: PenPoint[]): PenPoint[] {
  const x0 = Math.min(...route.map((p) => p.x));
  const y0 = Math.min(...route.map((p) => p.y));
  const width = Math.max(...route.map((p) => p.x)) - x0;
  const height = Math.max(...route.map((p) => p.y)) - y0;
  const k = SAVED_WIDTH / Math.max(width, height, 1);
  return route.map((p) => ({ x: (p.x - x0) * k, y: (p.y - y0) * k, up: p.up }));
}
