import './style.css';
import { config } from './config';
import { readPath, type PathEntry } from './path/geometry';
import entries from './path/name-path.json';
import { createScene, idleStrength, type Layout } from './scene';

const intro = document.querySelector<HTMLElement>('#intro')!;
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const nameplate = document.querySelector<HTMLElement>('#nameplate')!;
const context = canvas.getContext('2d')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const path = readPath(entries as PathEntry[], config.samples);
const draw = createScene(path);

let layout: Layout;
let progress = -1;
let idle = 0;
let before = 0;
let pending = 0;

function target(): number {
  if (reduced.matches) return 1;
  // The canvas is as tall as the largest viewport, so a phone's address bar
  // sliding away doesn't shift anything.
  return Math.min(1, Math.max(0, scrollY / (intro.offsetHeight - canvas.clientHeight)));
}

function measure(): void {
  intro.style.height = reduced.matches ? '100lvh' : `${(config.scrollScreens + 1) * 100}lvh`;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  nameplate.style.width = `${Math.min(config.header.width, width * config.header.maxWidthShare)}px`;
  const { x, y, width: w, height: h } = nameplate.getBoundingClientRect();
  layout = { width, height, header: { x, y, w, h } };

  const ratio = Math.min(devicePixelRatio, config.maxPixelRatio);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  wake();
}

function frame(now: number): void {
  const dt = Math.min(now - before, 50);
  before = now;
  const goal = target();
  if (progress < 0 || reduced.matches || config.scrollSoftness <= 0) progress = goal;
  else progress += (goal - progress) * (1 - Math.exp(-dt / config.scrollSoftness));
  if (Math.abs(goal - progress) < 1e-5) progress = goal;

  // The opening turns by itself only at the very top. Its angle is then held,
  // so the way back up matches the way down.
  const idling = idleStrength(progress) === 1;
  if (idling) {
    idle += dt / 1000 / config.opening.secondsPerTurn;
    if (idle > 0.5) idle -= 1;
  }
  draw(context, layout, progress, idle);
  // Nothing moves at rest further down, so stop drawing until the next scroll.
  pending = idling || progress !== goal ? requestAnimationFrame(frame) : 0;
}

function wake(): void {
  if (pending) return;
  before = performance.now();
  pending = requestAnimationFrame(frame);
}

function grain(): void {
  const { size, alpha } = config.grain;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const c = tile.getContext('2d')!;
  const image = c.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data.fill(Math.random() < 0.5 ? 0 : 255, i, i + 3);
    image.data[i + 3] = Math.random() * alpha * 255;
  }
  c.putImageData(image, 0, 0);
  const layer = document.querySelector<HTMLElement>('#grain')!;
  layer.style.backgroundImage = `url(${tile.toDataURL()})`;
  layer.style.backgroundSize = `${size / 2}px`;
}

grain();
measure();
new ResizeObserver(measure).observe(canvas);
addEventListener('scroll', wake, { passive: true });
reduced.addEventListener('change', measure);
