import { config } from './config';

/** A faint paper texture over the whole page. */
export function grain(layer: HTMLElement): void {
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
  layer.style.backgroundImage = `url(${tile.toDataURL()})`;
  layer.style.backgroundSize = `${size / 2}px`;
}
