// Writes the temporary "Sawan Panse" path. Run: node tools/make-temp-name.ts
// This overwrites src/path/name-path.json, including a path you drew yourself.
import { writeFileSync } from 'node:fs';
import { resampleClosed, writePath, type PenPoint } from '../src/path/geometry.ts';
import { closedHobby, type Knot } from './hobby.ts';

/**
 * "Sawan Panse" as one closed pen line, drawn by hand as knots.
 * Units: baseline y = 0, x-height 100, y up. Upright here, slanted on output.
 * The pen leaves the last e, sweeps back under the name and rises into the S,
 * so the loop closes without a jump.
 */
const SLANT = 0.2;

const at = (dx: number, knots: Knot[]): Knot[] =>
  knots.map(([x, y, ...dirs]) => [x + dx, y, ...dirs] as Knot);

const S: Knot[] = [
  [-66, -8, 78],
  [20, 96],
  [112, 200, 80],
  [82, 236, 180],
  [40, 186, 270],
  [80, 122],
  [122, 58, 270],
  [62, 0, 180],
  [2, 30, 90],
  [26, 50, 0],
];

const a: Knot[] = [
  [8, 78],
  [44, 100, 0],
  [80, 86, -32, 148],
  [44, 100, 180],
  [0, 46, 270],
  [36, 0, 0],
  [82, 94, 86, 266],
  [110, 0, 0],
];

const w: Knot[] = [
  [0, 98, 80, 262],
  [28, 0, 0],
  [58, 92, 84, 264],
  [86, 0, 0],
  [116, 98, 98],
];

const n: Knot[] = [
  [10, 99, 64, 268],
  [12, 0, 270, 90],
  [54, 100, 0],
  [80, 62, 270],
  [106, 0, 0],
];

const P: Knot[] = [
  [0, 66, 90],
  [0, 184, 90],
  [54, 232, 0],
  [104, 172, 270],
  [50, 112, 180],
  [0, 118, 172, 270],
  [0, 0, 270, 12],
];

const s: Knot[] = [
  [36, 114, 62, 274],
  [58, 36, 270],
  [30, 0, 180],
  [8, 10, 146, -34],
  [42, 0, 0],
];

const e: Knot[] = [
  [30, 40],
  [74, 74, 90],
  [44, 100, 180],
  [2, 46, 270],
  [46, 0, 0],
];

const tail: Knot[] = [
  [160, -20, -40],
  [130, -78, 188],
];

/** The letters in writing order, each with its offset. */
const letters: Knot[][] = [
  S,
  at(168, a),
  at(306, w),
  at(462, a),
  at(610, n),
  at(846, P),
  at(968, a),
  at(1112, n),
  at(1246, s),
  at(1336, e),
];

const knots: Knot[] = [...letters.flat(), ...at(1336, tail), [700, -62, 180], [0, -84, 178]];

// Everything between a letter's last knot and the next letter's first is a pen
// lift, including the way back under the name. It is drawn almost invisibly.
const lifted = new Set<number>();
let last = -1;
for (const letter of letters) {
  if (last >= 0) lifted.add(last);
  last += letter.length;
}
for (let k = last; k < knots.length; k++) lifted.add(k);

// The upstroke into the s is part of the letter, so only the start is lifted.
const upstroke = letters.slice(0, 8).flat().length - 1;

const STEPS = 48;
const isLifted = (i: number) => {
  const k = Math.floor(i / STEPS);
  return lifted.has(k) && !(k === upstroke && i % STEPS > STEPS * 0.35);
};
const points: PenPoint[] = closedHobby(knots, STEPS).map((p, i, all) => ({
  x: p.x + p.y * SLANT,
  y: -p.y,
  // A point is lifted if the stretch leading to it is.
  up: isLifted((i - 1 + all.length) % all.length),
}));
writeFileSync(new URL('../src/path/name-path.json', import.meta.url), writePath(resampleClosed(points, 2048)));
