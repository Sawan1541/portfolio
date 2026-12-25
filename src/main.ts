import './style.css';
import { config } from './config';
import { clamp, easings, lerp } from './ease';
import { grain } from './grain';
import { createLock } from './lock';
import { paceLoop, readPath, type PathEntry } from './path/geometry';
import entries from './path/name-path.json';
import { createPen, createTrail } from './pen';
import { createScene, type Layout, type Pose } from './scene';
import { phasesAt, totalSeconds } from './timeline';

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const nameplate = document.querySelector<HTMLElement>('#nameplate')!;
const context = canvas.getContext('2d')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const path = paceLoop(readPath(entries as PathEntry[], config.samples * 4), config.samples, config.pen);
const draw = createScene(path);

/**
 * waiting: the opening frame, turning slowly
 * playing: the timeline is running
 * skipping: easing to the end from wherever it was
 * leaving: the intro page fades out before a replay
 * done: the intro page
 */
type Mode = 'waiting' | 'playing' | 'skipping' | 'leaving' | 'done';

let mode: Mode = 'done';
/** Seconds spent in the current mode. */
let clock = 0;
let layout: Layout;
let before = 0;
let running = false;

let pen = createPen(0);
const pose: Pose = { build: 1, settle: 1, turn: pen.end, trail: createTrail(path.length) };
const ending = createTrail(path.length);
let skipFrom = { time: 0, build: 0, settle: 0, turn: 0 };
/** The canvas's opacity: only a replay changes it. */
let shown = 1;

const lock = createLock(() => {
  if (mode === 'waiting') enter('playing');
});

function enter(next: Mode): void {
  mode = next;
  clock = 0;
  document.documentElement.dataset.intro = next;
  if (next === 'playing') markSeen();
  wake();
}

/** Set the pose to a moment on the timeline. */
function poseAt(time: number): void {
  const phases = phasesAt(time);
  pose.build = phases.build;
  pose.settle = phases.settle;
  pose.turn = pen.turnAt(time);
  pen.trail(pose.trail, time);
}

function finish(): void {
  poseAt(totalSeconds);
  shown = 1;
  enter('done');
  lock.release();
}

function skip(): void {
  if (mode === 'leaving') return finish();
  if (mode !== 'waiting' && mode !== 'playing') return;
  const time = mode === 'playing' ? Math.min(clock, totalSeconds) : 0;
  skipFrom = { time, build: pose.build, settle: pose.settle, turn: pose.turn };
  pen.trail(ending, totalSeconds);
  markSeen();
  enter('skipping');
}

function replay(): void {
  if (mode !== 'done' || reduced.matches) return;
  lock.hold();
  enter('leaving');
}

function advance(dt: number): void {
  clock += dt;
  const { skipSeconds, replayFade } = config.playback;

  if (mode === 'waiting') {
    let turn = pose.turn + dt / config.opening.secondsPerTurn;
    if (turn > 0.5) turn -= 1;
    pen = createPen(turn);
    poseAt(0);
  } else if (mode === 'playing') {
    shown = Math.min(1, shown + dt / replayFade);
    if (clock >= totalSeconds) finish();
    else poseAt(clock);
  } else if (mode === 'skipping') {
    if (clock >= skipSeconds) return finish();
    const t = easings.soft(clamp(clock / skipSeconds));
    pose.build = lerp(skipFrom.build, 1, t);
    pose.settle = lerp(skipFrom.settle, 1, t);
    // Only the last part of a turn is left to make, however many remained.
    pose.turn = skipFrom.turn + (pen.end - skipFrom.turn - Math.floor(pen.end - skipFrom.turn)) * t;
    pen.trail(pose.trail, skipFrom.time, pose.turn);
    const { age, pace } = pose.trail;
    for (let i = 0; i < age.length; i++) {
      age[i] = lerp(age[i], ending.age[i], t);
      pace[i] = lerp(pace[i], ending.pace[i], t);
    }
    shown = Math.max(shown, t);
  } else if (mode === 'leaving') {
    shown = 1 - easings.soft(clamp(clock / replayFade));
    if (clock >= replayFade) {
      pen = createPen(0);
      poseAt(0);
      enter('playing');
    }
  }
}

function frame(now: number): void {
  // A long gap means the tab was hidden: carry on from there, don't leap ahead.
  const dt = Math.min(Math.max(now - before, 0), 250) / 1000;
  before = now;
  advance(dt);
  canvas.style.opacity = shown < 1 ? String(shown) : '';
  draw(context, layout, pose);
  // The intro page is still, so stop drawing once it is reached.
  running = mode !== 'done';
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

  const ratio = Math.min(devicePixelRatio, config.maxPixelRatio);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  // Resizing clears the canvas, so redraw before the browser paints.
  draw(context, layout, pose);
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
if (bypass) {
  poseAt(totalSeconds);
} else {
  poseAt(0);
  lock.hold();
}
grain(document.querySelector<HTMLElement>('#grain')!);
measure();
enter(bypass ? 'done' : 'waiting');

new ResizeObserver(measure).observe(canvas);
document.querySelector('#skip')!.addEventListener('click', skip);
document.querySelector('#replay')!.addEventListener('click', replay);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') skip();
});
reduced.addEventListener('change', () => {
  if (reduced.matches && mode !== 'done') finish();
});
