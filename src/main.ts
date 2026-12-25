import './style.css';
import { config } from './config';
import { crossfade } from './crossfade';
import { createCursor } from './cursor';
import { clamp } from './ease';
import { grain } from './grain';
import { createHint } from './hint';
import { createInput } from './input';
import { setLettering } from './lettering';
import { paceLoop, readPath, type PathEntry } from './path/geometry';
import entries from './path/name-path.json';
import { createPen, createTrail } from './pen';
import { createScene, type Bodies, type Layout, type Pose } from './scene';
import { createSpace } from './space';
import { momentAt, totalSeconds } from './timeline';

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const nameplate = document.querySelector<HTMLElement>('#nameplate')!;
setLettering(document.documentElement);
const placeHint = createHint(document.querySelector<HTMLElement>('#hint')!);
const skip = document.querySelector<HTMLButtonElement>('#skip')!;
const context = canvas.getContext('2d')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const path = paceLoop(readPath(entries as PathEntry[], config.samples * 4), config.samples, config.pen);
const { draw, largest } = createScene(path);
const backdrop = document.querySelector<HTMLCanvasElement>('#space')!;
const space = createSpace(backdrop, largest, () => paintSpace());

/**
 * opening: the first circle turns slowly, waiting
 * forward: the timeline is running
 * reverse: the timeline is running backwards
 * page:    the intro page
 */
type Mode = 'opening' | 'forward' | 'reverse' | 'page';

let mode: Mode = 'page';
/** Seconds since the timeline was set going, either way. */
let clock = 0;
/** How fast the timeline runs: 1 for the first play, quicker for every later one. */
let rate = 1;
/** The opening circle's pace: 1 is forwards, -1 backwards. */
let spin = 1;
let layout: Layout;
let before = 0;
let running = false;
/** The moment on the timeline being shown, and where that puts the circles. */
let shown = 0;
let bodies: Bodies;
/** The intro page is still, so its drawing is done once and kept. */
let drawn = false;

/** The pen's trip. The reverse retraces the same one the forward play took. */
let pen = createPen(0);
const pose: Pose = { build: 1, settle: 1, turn: 0, trail: createTrail(path.length), dot: 0 };

const input = createInput(
  (direction) => !reduced.matches && mode === (direction > 0 ? 'opening' : 'page'),
  (direction) => {
    if (direction > 0) markSeen();
    else rate = totalSeconds / config.replaySeconds;
    enter(direction > 0 ? 'forward' : 'reverse');
  },
);

const cursor = createCursor(
  () => space !== null && mode === 'page' && !reduced.matches,
  () => wake(),
);

function enter(next: Mode): void {
  mode = next;
  drawn = false;
  clock = 0;
  document.documentElement.dataset.intro = next;
  if (next === 'opening') input.listen();
  else if (next === 'page') input.release();
  else input.ignore();
  wake();
}

/** Ease straight to where the animation is heading, or past the opening frame. */
function skipAhead(): void {
  if (mode === 'page') return;
  // The background can only be copied right after it is drawn.
  paintSpace();
  crossfade(space ? [backdrop, canvas] : [canvas]);
  if (mode === 'reverse') {
    jumpTo(0);
    spin = 1;
    enter('opening');
  } else {
    markSeen();
    jumpTo(totalSeconds);
    enter('page');
  }
}

/** Set the pose to a moment on the timeline. Both directions use only this. */
function poseAt(time: number): void {
  shown = time;
  const { build, settle } = momentAt(time);
  pose.build = build;
  pose.settle = settle;
  pose.turn = pen.turnAt(time);
  pen.trail(pose.trail, time);
}

/** Go straight to one end of the timeline, with the dot already as it should be there. */
function jumpTo(time: number): void {
  poseAt(time);
  pose.dot = pen.done(time) ? 0 : 1;
}

function advance(dt: number): void {
  clock += dt;
  if (mode === 'opening') {
    const { secondsPerTurn, turnaround } = config.opening;
    spin = Math.min(1, spin + (2 * dt) / turnaround);
    let turn = pose.turn + (spin * dt) / secondsPerTurn;
    if (turn > 0.5) turn -= 1;
    else if (turn < -0.5) turn += 1;
    pen = createPen(turn);
    poseAt(0);
  } else if (mode === 'forward') {
    const time = clock * rate;
    poseAt(Math.min(time, totalSeconds));
    if (time >= totalSeconds) enter('page');
  } else if (mode === 'reverse') {
    const time = totalSeconds - clock * rate;
    poseAt(Math.max(time, 0));
    if (time <= 0) {
      spin = -1;
      enter('opening');
    }
  }
  // The dot fades out once the pen has reached the end of its path, which can carry
  // on into the intro page. It fades back in as the pen sets off again.
  const change = dt / config.pen.dotFade;
  pose.dot = clamp(pose.dot + (pen.done(shown) ? -change : change));
}

function paint(): void {
  bodies = draw(context, layout, pose);
}

function paintSpace(): void {
  space?.draw(layout.width, layout.height, bodies, pen, shown, cursor.at);
}

function frame(now: number): void {
  // A long gap means the tab was hidden: carry on from there, don't leap ahead.
  const dt = Math.min(Math.max(now - before, 0), 250) / 1000;
  before = now;
  advance(dt);
  const following = cursor.step(dt);
  if (!drawn) paint();
  paintSpace();
  // The intro page is still, so stop drawing once it is reached and the dot is gone,
  // unless the background is following the cursor.
  drawn = mode === 'page' && pose.dot === 0;
  running = !drawn || following;
  if (running) requestAnimationFrame(frame);
}

function wake(): void {
  if (running) return;
  running = true;
  before = performance.now();
  requestAnimationFrame(frame);
}

function measure(): void {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  nameplate.style.width = `${Math.min(config.header.width, width * config.header.maxWidthShare)}px`;
  const { x, y, width: w, height: h } = nameplate.getBoundingClientRect();
  layout = { width, height, header: { x, y, w, h } };

  placeHint(height / 2 + Math.min(width, height) * config.opening.radius);

  const ratio = Math.min(devicePixelRatio, config.maxPixelRatio);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  // Resizing clears the canvas, so redraw before the browser paints.
  space?.resize(width, height);
  paint();
  paintSpace();
}

const SEEN = 'intro-seen';
// Storage can be blocked. The intro then simply plays on each visit.
function seen(): boolean {
  try {
    return sessionStorage.getItem(SEEN) !== null;
  } catch {
    return false;
  }
}
function markSeen(): void {
  try {
    sessionStorage.setItem(SEEN, '1');
  } catch {}
}

// A link to a particular section goes straight there.
const bypass = reduced.matches || seen() || location.hash.length > 1;
jumpTo(bypass ? totalSeconds : 0);
if (!space) grain(document.querySelector<HTMLElement>('#grain')!);
measure();
enter(bypass ? 'page' : 'opening');

skip.addEventListener('click', (e) => {
  // The second half of a double click would skip again.
  if (e.detail > 1) return;
  skipAhead();
  // Keyboard users keep their place while the button is still there.
  if (e.detail > 0 || mode === 'page') skip.blur();
});
// Holding Enter down would press it over and over.
skip.addEventListener('keydown', (e) => {
  if (e.repeat && e.key === 'Enter') e.preventDefault();
});

new ResizeObserver(measure).observe(canvas);
// If the browser's graphics process restarts, the canvas comes back empty and with
// its scale reset. Set it up again and redraw the moment being shown.
canvas.addEventListener('contextrestored', measure);
reduced.addEventListener('change', () => {
  if (!reduced.matches || mode === 'page') return;
  jumpTo(totalSeconds);
  enter('page');
});
