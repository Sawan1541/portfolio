// Still images of the current path file, to check a new path. Dev only.
import { dft } from '../path/dft';
import { readPath, type PathEntry, type Point } from '../path/geometry';
import entries from '../path/name-path.json';

const N = 2048;
const path = readPath(entries as PathEntry[], N);
const { center, circles } = dft(path);

const xs = path.map((p) => p.x);
const ys = path.map((p) => p.y);
const box = { x: Math.min(...xs), y: Math.min(...ys), w: 0, h: 0 };
box.w = Math.max(...xs) - box.x;
box.h = Math.max(...ys) - box.y;

function draw(canvas: HTMLCanvasElement, pts: Point[], width: number): void {
  const dpr = devicePixelRatio;
  const W = canvas.clientWidth;
  const pad = W * 0.04;
  const k = (W - pad * 2) / box.w;
  const H = box.h * k + pad * 2;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr);
  c.lineWidth = width;
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = '#e6e0d4';
  c.beginPath();
  for (const p of pts) c.lineTo(pad + (p.x - box.x) * k, pad + (p.y - box.y) * k);
  c.closePath();
  c.stroke();
}

function rebuild(count: number): Point[] {
  return path.map((_, i) => {
    let { x, y } = center;
    for (let j = 0; j < count; j++) {
      const a = circles[j].phase + (2 * Math.PI * circles[j].freq * i) / N;
      x += circles[j].radius * Math.cos(a);
      y += circles[j].radius * Math.sin(a);
    }
    return { x, y };
  });
}

draw(document.querySelector('#full')!, path, 1.6);
for (const count of [2, 6, 16, 40, 90, 160]) {
  const fig = document.createElement('div');
  const label = document.createElement('p');
  const canvas = document.createElement('canvas');
  label.textContent = `${count} circles`;
  fig.append(label, canvas);
  document.querySelector('#steps')!.append(fig);
  draw(canvas, rebuild(count), 1.1);
}
