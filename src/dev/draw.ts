// Draw the name by hand and save it as a path file. Dev only.
import { config } from '../config';
import { writePath, type PenPoint, type Point } from '../path/geometry';
import { normalise, strokesToRoute } from './strokes';

const canvas = document.querySelector<HTMLCanvasElement>('#pad')!;
const undo = document.querySelector<HTMLButtonElement>('#undo')!;
const clear = document.querySelector<HTMLButtonElement>('#clear')!;
const save = document.querySelector<HTMLButtonElement>('#save')!;
const c = canvas.getContext('2d')!;

let strokes: Point[][] = [];
/** Earlier states, so Undo can bring back a cleared drawing too. */
let history: Point[][][] = [];
let route: PenPoint[] = [];
let current: Point[] | null = null;
let pointer = -1;
let stylus = false;

function trace(points: PenPoint[], closed: boolean): void {
  c.strokeStyle = config.color.bone;
  c.lineWidth = 2;
  c.lineJoin = c.lineCap = 'round';
  const n = points.length;
  for (const up of [false, true]) {
    c.globalAlpha = up ? 0.22 : 0.95;
    c.beginPath();
    for (let i = closed ? 0 : 1; i < n; i++) {
      if (!!points[i].up !== up) continue;
      const from = points[(i - 1 + n) % n];
      c.moveTo(from.x, from.y);
      c.lineTo(points[i].x, points[i].y);
    }
    c.stroke();
  }
}

function render(): void {
  c.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  if (route.length) trace(route, true);
  if (current) trace(current, false);
}

function change(next: Point[][]): void {
  strokes = next;
  route = strokes.length ? strokesToRoute(strokes) : [];
  undo.disabled = history.length === 0;
  clear.disabled = save.disabled = strokes.length === 0;
  render();
}

function commit(next: Point[][]): void {
  history.push(strokes);
  change(next);
}

function resize(): void {
  const ratio = devicePixelRatio;
  canvas.width = canvas.clientWidth * ratio;
  canvas.height = canvas.clientHeight * ratio;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  render();
}

function add(e: PointerEvent): void {
  const { left, top } = canvas.getBoundingClientRect();
  const events = e.getCoalescedEvents?.() ?? [];
  for (const { clientX, clientY } of events.length ? events : [e]) {
    current!.push({ x: clientX - left, y: clientY - top });
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'pen') stylus = true;
  // Once a stylus is in use, a touch is most likely a resting palm.
  if (current || e.button !== 0 || (stylus && e.pointerType === 'touch')) return;
  pointer = e.pointerId;
  canvas.setPointerCapture(pointer);
  current = [];
  add(e);
  render();
});

canvas.addEventListener('pointermove', (e) => {
  if (!current || e.pointerId !== pointer) return;
  add(e);
  render();
});

canvas.addEventListener('pointerup', (e) => {
  if (!current || e.pointerId !== pointer) return;
  const stroke = current;
  current = null;
  commit([...strokes, stroke]);
});

canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== pointer) return;
  current = null;
  render();
});

undo.addEventListener('click', () => {
  if (!current && history.length) change(history.pop()!);
});
clear.addEventListener('click', () => {
  if (!current) commit([]);
});
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo.click();
  }
});

save.addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([writePath(normalise(route))], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'name-path.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});

new ResizeObserver(resize).observe(canvas);
change([]);
