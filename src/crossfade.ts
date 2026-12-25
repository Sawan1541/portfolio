import { config } from './config';

/**
 * Ease from what the canvases show now to whatever is drawn on them next. A still
 * copy is laid over them and fades away. An earlier copy that is still fading
 * stays on top, so skipping twice in a row is smooth too.
 */
export function crossfade(canvases: HTMLCanvasElement[]): void {
  const top = canvases[canvases.length - 1];
  const copy = document.createElement('canvas');
  copy.className = 'copy';
  copy.width = top.width;
  copy.height = top.height;
  const c = copy.getContext('2d')!;
  c.fillStyle = getComputedStyle(document.documentElement).backgroundColor;
  c.fillRect(0, 0, copy.width, copy.height);
  for (const canvas of canvases) c.drawImage(canvas, 0, 0, copy.width, copy.height);
  top.after(copy);

  const fade = copy.animate({ opacity: [1, 0] }, { duration: config.skipSeconds * 1000, easing: 'ease-in-out', fill: 'forwards' });
  fade.onfinish = () => copy.remove();
  // A graphics restart would leave the copy empty.
  copy.addEventListener('contextlost', () => copy.remove());
}
