import { config } from './config';
import { clamp, easings, lerp } from './ease';
import { blurLoop, longestLift, type PenPoint } from './path/geometry';
import type { Trail } from './pen';

const TAU = Math.PI * 2;
/** Steps the fade and the cooling are drawn in: fine enough not to show. */
const SHADES = 96;
const TONES = 32;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export type InkFrame = {
  /** The whole line, x then y, in path units. */
  curve: Float32Array;
  toX: (x: number) => number;
  toY: (y: number) => number;
  /** Where the pen is, in points along the path, and how many the trail spans. */
  head: number;
  length: number;
  trail: Trail;
  /** 0: the trail fades out to its end. 1: it is equally strong throughout. */
  solid: number;
  strength: number;
  /** How far lifted moves have faded, 0 to 1. */
  lifting: number;
  /** How far the name has settled into the page, 0 to 1. */
  settled: number;
};

/** Draws the line as ink. All of its variation comes from the pen's motion. */
export function createInk(path: PenPoint[]) {
  const { ink, color } = config;
  const n = path.length;
  const width = new Float32Array(n);
  const pool = new Float32Array(n);
  const px = new Float32Array(n);
  const py = new Float32Array(n);

  // Lifts ease in and out, like a pen leaving the paper.
  const lifted = Float32Array.from(path, (p) => (p.up ? 1 : 0));
  blurLoop(lifted, 3);
  // How faint each lift gets. The underline is by far the longest one. It is
  // widened a little to cover the soft ends made by the blur.
  const faint = new Float32Array(n).fill(ink.joinAlpha);
  const underline = longestLift(path);
  for (let i = -10; i < underline.length + 10; i++) faint[(underline.start + i + n) % n] = ink.underlineAlpha;

  let total = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [path[i], path[(i + 1) % n]];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const averageStep = total / n;

  const [hot, cold] = [channels(color.copper), channels(color.bone)];
  const tones = Array.from({ length: TONES + 1 }, (_, i) => {
    const [r, g, b] = hot.map((v, k) => Math.round(lerp(v, cold[k], i / TONES)));
    return `rgb(${r} ${g} ${b})`;
  });

  const poolStart = Math.cos((ink.poolFrom * Math.PI) / 180);
  const poolEnd = Math.cos((ink.poolFull * Math.PI) / 180);

  /** Work out the line width at every point, in px. */
  function measure({ curve, trail, settled }: InkFrame): void {
    const at = (i: number) => (((i % n) + n) % n) * 2;
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(i - 1), at(i + 1)];
      width[i] = Math.hypot(curve[b] - curve[a], curve[b + 1] - curve[a + 1]) / 2 / averageStep;

      // How sharply the line turns over a few points either side.
      const [p, q, r] = [at(i - 3), at(i), at(i + 3)];
      const [ux, uy] = [curve[q] - curve[p], curve[q + 1] - curve[p + 1]];
      const [vx, vy] = [curve[r] - curve[q], curve[r + 1] - curve[q + 1]];
      const cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
      pool[i] = easings.soft(clamp((poolStart - cos) / (poolStart - poolEnd)));
    }
    blurLoop(width, ink.smoothing * n);
    blurLoop(pool, 2);
    const scale = lerp(1, ink.settledWidth, settled);
    for (let i = 0; i < n; i++) {
      const speed = width[i] * trail.pace[i];
      const fast = easings.soft(clamp((speed - ink.slowSpeed) / (ink.fastSpeed - ink.slowSpeed)));
      const spread = easings.soft(clamp(trail.age[i] / ink.poolSeconds));
      const down = 1 - lifted[i];
      const written = lerp(ink.slowWidth, ink.fastWidth, fast) + ink.poolWidth * pool[i] * spread * down;
      width[i] = written * lerp(ink.liftedWidth, 1, down) * scale;
    }
  }

  return function drawInk(c: CanvasRenderingContext2D, frame: InkFrame): void {
    const { curve, toX, toY, head, length, trail, solid, strength, lifting, settled } = frame;
    measure(frame);
    for (let i = 0; i < n; i++) {
      px[i] = toX(curve[i * 2]);
      py[i] = toY(curve[i * 2 + 1]);
    }

    // The line is filled as a ribbon rather than stroked piece by piece. Each
    // run of one shade is a single shape, so its pieces can't overlap into beads.
    const wrap = (i: number) => ((i % n) + n) % n;
    const newest = Math.floor(head);
    let shade = -1;
    let tone = -1;
    const flush = () => {
      if (shade <= 0) return;
      c.globalAlpha = shade / SHADES;
      c.fillStyle = tones[tone];
      c.fill();
    };
    const alphaAt = (i: number, k: number) =>
      lerp(1 - k / length, 1, solid) * strength * lerp(1, faint[i], lifted[i] * lifting);
    const coolAt = (i: number) => Math.max(1 - (1 - clamp(trail.age[i] / ink.coolSeconds)) ** 2, settled);

    // The last little stretch, from the newest whole point up to the pen.
    const [from, next] = [wrap(newest), wrap(newest + 1)];
    c.globalAlpha = alphaAt(from, 0);
    c.strokeStyle = tones[Math.round(coolAt(from) * TONES)];
    c.lineWidth = width[from];
    c.beginPath();
    c.moveTo(px[from], py[from]);
    c.lineTo(lerp(px[from], px[next], head - newest), lerp(py[from], py[next], head - newest));
    c.stroke();

    const steps = Math.min(Math.floor(length), n - 1);
    /** Direction and half-width offset at the last drawn point. */
    let [lastX, lastY] = [0, 0];
    let [sideX, sideY] = [0, 0];
    for (let k = 0; k < steps; k++) {
      const a = wrap(newest - k);
      const b = wrap(newest - k - 1);
      const [dx, dy] = [px[b] - px[a], py[b] - py[a]];
      const d = Math.hypot(dx, dy);
      if (d < 1e-4) continue;
      const [ux, uy] = [dx / d, dy / d];

      const nextShade = Math.round(alphaAt(a, k) * SHADES);
      const nextTone = Math.round(coolAt(a) * TONES);
      if (nextShade !== shade || nextTone !== tone) {
        flush();
        shade = nextShade;
        tone = nextTone;
        c.beginPath();
      }

      // Follow the corner on gentle bends. Round it off on sharp ones.
      const half = width[a] / 2;
      const gentle = lastX * ux + lastY * uy > 0.9;
      if (!gentle) {
        if (k > 0) {
          c.moveTo(px[a] + half, py[a]);
          c.arc(px[a], py[a], half, 0, TAU);
        }
        [sideX, sideY] = [-uy * half, ux * half];
      }
      const e = wrap(newest - k - 2);
      const [fx, fy] = [px[e] - px[b], py[e] - py[b]];
      const f = Math.hypot(fx, fy) || 1;
      let [nx, ny] = [ux, uy];
      if ((fx * ux + fy * uy) / f > 0.9) {
        nx += fx / f;
        ny += fy / f;
      }
      const s = width[b] / 2 / (Math.hypot(nx, ny) || 1);
      const [endX, endY] = [-ny * s, nx * s];
      // Wound the same way as the arcs, so overlaps join up instead of cancelling.
      c.moveTo(px[a] + sideX, py[a] + sideY);
      c.lineTo(px[a] - sideX, py[a] - sideY);
      c.lineTo(px[b] - endX, py[b] - endY);
      c.lineTo(px[b] + endX, py[b] + endY);
      c.closePath();
      [lastX, lastY, sideX, sideY] = [ux, uy, endX, endY];
    }
    flush();
  };
}
