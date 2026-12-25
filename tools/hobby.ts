import type { Point } from '../src/path/geometry.ts';

/**
 * Hobby's spline (the METAFONT curve): a smooth cubic through a list of knots.
 * A knot may pin the pen's direction in degrees. Giving a separate outgoing
 * direction makes a cusp, which is how the pen reverses on a stem.
 */
export type Knot = [x: number, y: number, dir?: number, dirOut?: number];

const RAD = Math.PI / 180;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function velocity(theta: number, phi: number): number {
  const st = Math.sin(theta);
  const sp = Math.sin(phi);
  const ct = Math.cos(theta);
  const cp = Math.cos(phi);
  const num = 2 + Math.SQRT2 * (st - sp / 16) * (sp - st / 16) * (ct - cp);
  const den = 3 * (1 + 0.5 * (Math.sqrt(5) - 1) * ct + 0.5 * (3 - Math.sqrt(5)) * cp);
  return num / den;
}

/** Flatten one run of knots whose first and last directions are pinned. */
function run(knots: Knot[], out: Point[], steps: number): void {
  const n = knots.length - 1;
  const len: number[] = [];
  const ang: number[] = [];
  for (let k = 0; k < n; k++) {
    const dx = knots[k + 1][0] - knots[k][0];
    const dy = knots[k + 1][1] - knots[k][1];
    len.push(Math.hypot(dx, dy));
    ang.push(Math.atan2(dy, dx));
  }
  const psi = new Array<number>(n + 1).fill(0);
  for (let k = 1; k < n; k++) psi[k] = wrap(ang[k] - ang[k - 1]);

  const theta = new Array<number>(n + 1).fill(0);
  theta[0] = wrap((knots[0][3] ?? knots[0][2]!) * RAD - ang[0]);
  theta[n] = wrap(knots[n][2]! * RAD - ang[n - 1]);

  // Tridiagonal solve for the interior turning angles.
  const c = new Array<number>(n + 1).fill(0);
  const r = theta.slice();
  for (let k = 1; k < n; k++) {
    const a = 1 / len[k - 1];
    const d = 1 / len[k];
    const b = 2 * (a + d);
    const m = b - a * c[k - 1];
    c[k] = d / m;
    r[k] = (-2 * a * psi[k] - d * psi[k + 1] - a * r[k - 1]) / m;
  }
  for (let k = n - 1; k > 0; k--) theta[k] = r[k] - c[k] * theta[k + 1];

  for (let k = 0; k < n; k++) {
    const phi = -psi[k + 1] - theta[k + 1];
    const [x0, y0] = knots[k];
    const [x3, y3] = knots[k + 1];
    const h0 = len[k] * velocity(theta[k], phi);
    const h1 = len[k] * velocity(phi, theta[k]);
    const x1 = x0 + h0 * Math.cos(ang[k] + theta[k]);
    const y1 = y0 + h0 * Math.sin(ang[k] + theta[k]);
    const x2 = x3 - h1 * Math.cos(ang[k] - phi);
    const y2 = y3 - h1 * Math.sin(ang[k] - phi);
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const b0 = u * u * u;
      const b1 = 3 * u * u * t;
      const b2 = 3 * u * t * t;
      const b3 = t * t * t;
      out.push({ x: b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3, y: b0 * y0 + b1 * y1 + b2 * y2 + b3 * y3 });
    }
  }
}

/** Flatten a closed loop of knots. The first knot must pin a direction. */
export function closedHobby(knots: Knot[], steps = 48): Point[] {
  const first = knots[0];
  const loop: Knot[] = [...knots, [first[0], first[1], first[2]]];
  const out: Point[] = [];
  let start = 0;
  for (let k = 1; k < loop.length; k++) {
    if (loop[k][2] === undefined) continue;
    run(loop.slice(start, k + 1), out, steps);
    start = k;
  }
  return out;
}
