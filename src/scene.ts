import { config } from './config';
import { clamp, easings, lerp, ramp } from './ease';
import { createInk } from './ink';
import { dft } from './path/dft';
import { longestLift, type PenPoint, type Point } from './path/geometry';
import type { Trail } from './pen';

const TAU = Math.PI * 2;

type Box = { x: number; y: number; w: number; h: number };
export type Layout = { width: number; height: number; header: Box };

/** Everything that changes over time. A frame depends only on this. */
export type Pose = {
  /** 0 to 1: circles joining, and the name moving to its place. */
  build: number;
  settle: number;
  /** Turns the pen has made round the path, and the ink it left behind. */
  turn: number;
  trail: Trail;
  /** Seconds on the timeline that pass in each real second. */
  rate: number;
};

/** Where the largest circles and the pen are on the screen, in px. */
export type Bodies = { circles: { x: number; y: number; r: number }[]; pen: Point };

const mix = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
function bounds(points: Point[]): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x: x0, y: y0, w: x1 - x0 || 1, h: y1 - y0 || 1 };
}

export function createScene(path: PenPoint[]) {
  const n = path.length;
  const { center, circles: all } = dft(path);
  const circles = all.slice(0, config.circles);
  const count = circles.length;
  const box = bounds(path.filter((p) => !p.up));
  const drawInk = createInk(path);
  const boxCenter = { x: box.x + box.w / 2, y: box.y + box.h / 2 };

  // curves[k] is the whole line as drawn by the k largest circles. Working
  // these out once makes each frame a blend of two neighbours.
  const curves: Float32Array[] = [new Float32Array(n * 2)];
  for (let i = 0; i < n; i++) curves[0].set([center.x, center.y], i * 2);
  for (const { freq, radius, phase } of circles) {
    const curve = curves[curves.length - 1].slice();
    for (let i = 0; i < n; i++) {
      const a = phase + (TAU * freq * i) / n;
      curve[i * 2] += radius * Math.cos(a);
      curve[i * 2 + 1] += radius * Math.sin(a);
    }
    curves.push(curve);
  }

  // Where the last letter ends. From there the pen only makes its way back.
  const nameEnd = longestLift(path).start;

  // One blended curve, reused every frame.
  const curve = new Float32Array(n * 2);

  const largest = circles.slice(0, config.space.bodies);

  function draw(c: CanvasRenderingContext2D, layout: Layout, pose: Pose): Bodies {
    const bodies: Bodies = { circles: largest.map(() => ({ x: 0, y: 0, r: 0 })), pen: { x: 0, y: 0 } };
    const { color, chain, ink, opening, pen, orbits } = config;
    const { build, settle: ending, turn, trail, rate } = pose;
    const { width: W, height: H, header } = layout;
    const side = Math.min(W, H);
    const middle = { x: W / 2, y: H / 2 };

    // Circles arrive one at a time, quickening as they get smaller.
    const amount = Math.pow(count, build);
    const whole = Math.min(Math.floor(amount), count);
    const partial = easings.smooth(clamp(amount - whole));
    const weight = (j: number) => (j < whole ? 1 : j === whole ? partial : 0);

    // Camera while building: from the first circle out to the whole name.
    const zoom = ramp(0, 0.42, build);
    const nameScale = Math.min(
      Math.min(W * config.name.widthShare, config.name.maxWidth) / box.w,
      (H * config.name.heightShare) / box.h,
    );
    const openScale = (side * opening.radius) / circles[0].radius;
    const scale = openScale * Math.pow(nameScale / openScale, zoom);
    const focus = mix(center, boxCenter, zoom);

    // The name's own camera, which carries on into the header.
    const headerScale = Math.min(header.w / box.w, header.h / box.h);
    const lineScale = scale * Math.pow(headerScale / scale, ending);
    const lineAt = mix(middle, { x: header.x + header.w / 2, y: header.y + header.h / 2 }, ending);

    c.clearRect(0, 0, W, H);

    // The chain of circles, opening out into concentric orbits.
    c.strokeStyle = color.bone;
    c.lineWidth = chain.hairline;
    const visible = lerp(1, 0.6, ramp(0.4, 1, build));
    let hub = { x: middle.x + (center.x - focus.x) * scale, y: middle.y + (center.y - focus.y) * scale };
    let dot = hub;
    const arms = new Path2D();
    arms.moveTo(hub.x, hub.y);
    for (let j = 0; j < count; j++) {
      const w = weight(j);
      if (w === 0) break;
      const { freq, radius, phase } = circles[j];
      const r = radius * scale * w;
      const a = phase + TAU * freq * turn;
      const tip = { x: hub.x + r * Math.cos(a), y: hub.y + r * Math.sin(a) };
      arms.lineTo(tip.x, tip.y);

      const isOrbit = j < orbits.radii.length;
      const spreads = isOrbit || j < orbits.spread;
      const target = side * orbits.radii[orbits.radii.length - 1 - (j % orbits.radii.length)];
      const at = spreads ? mix(hub, middle, ending) : hub;
      const size = spreads ? lerp(r, target, ending) : r;
      if (j < largest.length) bodies.circles[j] = { ...at, r };
      // Tiny circles crowd around the pen, so they are drawn fainter.
      const chainAlpha = chain.circleAlpha * visible * w * Math.min(1, r / chain.fullCircleRadius);
      const alpha = spreads
        ? lerp(chainAlpha, isOrbit ? orbits.alpha : 0, ending)
        : chainAlpha * (1 - ramp(0, 0.15, ending));
      if (size > 0.6 && alpha > 0.004) {
        c.globalAlpha = alpha;
        c.beginPath();
        c.arc(at.x, at.y, size, 0, TAU);
        c.stroke();
      }
      // The pen itself, now unseen, ends up riding the outermost orbit.
      if (j === 0) dot = { x: middle.x + target * Math.cos(a), y: middle.y + target * Math.sin(a) };
      hub = tip;
    }
    c.globalAlpha = chain.armAlpha * visible * (1 - ramp(0, 0.5, ending));
    if (c.globalAlpha > 0) c.stroke(arms);

    // The line itself, trailing back from the pen.
    const from = curves[whole];
    const to = curves[Math.min(whole + 1, count)];
    for (let i = 0; i < n * 2; i++) curve[i] = lerp(from[i], to[i], partial);
    const toX = (x: number) => lineAt.x + (x - focus.x) * lineScale;
    const toY = (y: number) => lineAt.y + (y - focus.y) * lineScale;
    drawInk(c, {
      curve,
      toX,
      toY,
      head: turn * n,
      length: lerp(ink.openingTrail, 1, ramp(0.02, 0.4, build)) * n,
      trail,
      solid: ramp(0.35, 0.92, build),
      strength: lerp(ink.openingAlpha, ink.nameAlpha, ramp(0, 0.5, build)),
      lifting: ramp(0.4, 0.95, build),
      settled: ending,
    });

    // The dot is the pen's tip until the name is written, then fades where it ends.
    const written = turn >= 1 + nameEnd / n;
    const faded = written ? easings.smooth(clamp(trail.age[nameEnd] / (pen.dotFade * rate))) : 0;
    if (faded < 1) {
      const tip = written ? { x: toX(curve[nameEnd * 2]), y: toY(curve[nameEnd * 2 + 1]) } : hub;
      c.globalAlpha = 1 - faded;
      c.fillStyle = color.copper;
      c.beginPath();
      c.arc(tip.x, tip.y, pen.dotRadius, 0, TAU);
      c.fill();
    }
    bodies.pen = mix(hub, dot, ending);
    return bodies;
  }

  return { draw, largest };
}
