import { config } from './config';
import { dft } from './path/dft';
import type { PenPoint, Point } from './path/geometry';

const TAU = Math.PI * 2;
/** Steps the trail's fade is drawn in. */
const SHADES = 40;

type Box = { x: number; y: number; w: number; h: number };
export type Layout = { width: number; height: number; header: Box };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
/** Eased 0 to 1 as v goes from a to b, flat at both ends. */
const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** Strength of the opening's own slow turn at a scroll position. */
export const idleStrength = (progress: number) => 1 - ease(0.003, 0.05, progress);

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

  /** Draw one frame. It depends only on its arguments, so scrolling reverses exactly. */
  return function draw(c: CanvasRenderingContext2D, layout: Layout, progress: number, idle: number): void {
    const { color, line, timeline, opening, pen, orbits } = config;
    const { width: W, height: H, header } = layout;
    const side = Math.min(W, H);
    const middle = { x: W / 2, y: H / 2 };

    const build = clamp(progress / timeline.buildEnd);
    const ending = ease(timeline.endingStart, 1, progress);
    const drift = clamp((progress - timeline.endingStart) / (1 - timeline.endingStart));
    const turn = build * pen.turns + drift * pen.endingDrift + idle * idleStrength(progress);

    // Circles arrive one at a time, quickening as they get smaller.
    const amount = Math.pow(count, build);
    const whole = Math.min(Math.floor(amount), count);
    const partial = ease(0, 1, amount - whole);
    const weight = (j: number) => (j < whole ? 1 : j === whole ? partial : 0);

    // Camera while building: from the first circle out to the whole name.
    const settle = ease(0, 0.42, build);
    const nameScale = Math.min(
      Math.min(W * config.name.widthShare, config.name.maxWidth) / box.w,
      (H * config.name.heightShare) / box.h,
    );
    const openScale = (side * opening.radius) / circles[0].radius;
    const scale = openScale * Math.pow(nameScale / openScale, settle);
    const focus = mix(center, boxCenter, settle);

    // The name's own camera, which carries on into the header.
    const headerScale = Math.min(header.w / box.w, header.h / box.h);
    const lineScale = scale * Math.pow(headerScale / scale, ending);
    const lineAt = mix(middle, { x: header.x + header.w / 2, y: header.y + header.h / 2 }, ending);

    c.clearRect(0, 0, W, H);
    c.lineJoin = 'round';

    // The chain of circles, opening out into concentric orbits.
    c.strokeStyle = color.bone;
    c.lineWidth = line.hairline;
    const visible = lerp(1, 0.6, ease(0.4, 1, build));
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
      // Tiny circles crowd around the pen, so they are drawn fainter.
      const chainAlpha = line.circleAlpha * visible * w * Math.min(1, r / line.fullCircleRadius);
      const alpha = spreads
        ? lerp(chainAlpha, isOrbit ? orbits.alpha : 0, ending)
        : chainAlpha * (1 - ease(0, 0.15, ending));
      if (size > 0.6 && alpha > 0.004) {
        c.globalAlpha = alpha;
        c.beginPath();
        c.arc(at.x, at.y, size, 0, TAU);
        c.stroke();
      }
      // The pen's point ends up riding the outermost orbit.
      if (j === 0) dot = { x: middle.x + target * Math.cos(a), y: middle.y + target * Math.sin(a) };
      hub = tip;
    }
    c.globalAlpha = line.armAlpha * visible * (1 - ease(0, 0.5, ending));
    if (c.globalAlpha > 0) c.stroke(arms);

    // The line itself, trailing back from the pen.
    const from = curves[whole];
    const to = curves[Math.min(whole + 1, count)];
    const px = (i: number) => lineAt.x + (lerp(from[i * 2], to[i * 2], partial) - focus.x) * lineScale;
    const py = (i: number) => lineAt.y + (lerp(from[i * 2 + 1], to[i * 2 + 1], partial) - focus.y) * lineScale;

    const length = lerp(line.openingTrail, 1, ease(0.02, 0.4, build)) * n;
    const solid = ease(0.35, 0.92, build);
    const strength = lerp(line.openingAlpha, line.nameAlpha, ease(0, 0.5, build));
    const lifted = lerp(1, line.penUpAlpha, ease(0.4, 0.95, build));
    const head = (((turn % 1) + 1) % 1) * n;
    const newest = Math.floor(head);
    const wrap = (i: number) => ((i % n) + n) % n;

    c.lineWidth = lerp(1, line.name, settle);
    c.beginPath();
    c.moveTo(hub.x, hub.y);
    // Before the ending the pen touches the line. After it, the line has left.
    if (ending > 0) c.moveTo(px(newest), py(newest));
    else c.lineTo(px(newest), py(newest));
    let shade = SHADES;
    let up = path[wrap(newest + 1)].up;
    const flush = () => {
      c.globalAlpha = (shade / SHADES) * strength * (up ? lifted : 1);
      c.stroke();
    };
    const steps = Math.min(Math.floor(length), n);
    for (let k = 1; k <= steps; k++) {
      const older = wrap(newest - k);
      const nextShade = Math.round(SHADES * lerp(1 - k / length, 1, solid));
      const nextUp = path[wrap(older + 1)].up;
      if (nextShade !== shade || nextUp !== up) {
        flush();
        shade = nextShade;
        up = nextUp;
        const last = wrap(older + 1);
        c.beginPath();
        c.moveTo(px(last), py(last));
      }
      c.lineTo(px(older), py(older));
    }
    flush();

    const point = mix(hub, dot, ending);
    c.globalAlpha = 1;
    c.fillStyle = color.copper;
    c.beginPath();
    c.arc(point.x, point.y, pen.dotRadius, 0, TAU);
    c.fill();
  };
}
