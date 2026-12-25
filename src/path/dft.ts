import type { Point } from './geometry';

/** One rotating circle: turns `freq` times per loop, starting at `phase`. */
export type Circle = { freq: number; radius: number; phase: number };

/**
 * Complex discrete Fourier transform of a closed path, treating each point as
 * x + iy. Returns the constant term (centre) and the circles, largest first.
 */
export function dft(points: Point[]): { center: Point; circles: Circle[] } {
  const n = points.length;
  const cos = new Float64Array(n);
  const sin = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  let center: Point = { x: 0, y: 0 };
  const circles: Circle[] = [];
  for (let k = 0; k < n; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const w = (k * i) % n;
      re += points[i].x * cos[w] + points[i].y * sin[w];
      im += points[i].y * cos[w] - points[i].x * sin[w];
    }
    re /= n;
    im /= n;
    if (k === 0) center = { x: re, y: im };
    else circles.push({ freq: k <= n / 2 ? k : k - n, radius: Math.hypot(re, im), phase: Math.atan2(im, re) });
  }
  circles.sort((a, b) => b.radius - a.radius);
  return { center, circles };
}
