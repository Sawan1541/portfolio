import { config } from './config';

/** Texels across one speck, so the tile holds enough detail to be stretched. */
export const SPECK = 4;
export const FINE = 1024;
export const BROAD = 256;
/** Stored values reach this many times the contrast either side of the base tone. */
export const RANGE = 5;

/** Always the same sequence, so the grain is the same on every visit. */
function sequence(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Color = [number, number, number];

/** Scatter soft round specks over a tile that joins up with itself at the edges. */
function scatter(out: Float32Array, size: number, count: number, width: number, random: () => number, tone: () => Color): void {
  for (let i = 0; i < count; i++) {
    const [x, y] = [random() * size, random() * size];
    const r = width * (0.75 + 0.4 * random());
    const color = tone();
    for (let v = Math.ceil(y - r); v < y + r; v++) {
      for (let u = Math.ceil(x - r); u < x + r; u++) {
        const d = ((u - x) ** 2 + (v - y) ** 2) / (r * r);
        if (d >= 1) continue;
        const k = (1 - d) ** 2;
        const at = (((v + size) % size) * size + ((u + size) % size)) * 3;
        out[at] += color[0] * k;
        out[at + 1] += color[1] * k;
        out[at + 2] += color[2] * k;
      }
    }
  }
}

/** Scale to a typical strength of 1, centred on no change. */
function level(data: Float32Array): void {
  let [sum, squares] = [0, 0];
  for (const v of data) sum += v;
  const mean = sum / data.length;
  for (const v of data) squares += (v - mean) ** 2;
  const scale = 1 / Math.sqrt(squares / data.length);
  for (let i = 0; i < data.length; i++) data[i] = (data[i] - mean) * scale;
}

function encode(data: Float32Array): Uint8Array {
  const pixels = new Uint8Array((data.length / 3) * 4);
  for (let i = 0; i < data.length / 3; i++) {
    for (let k = 0; k < 3; k++) {
      pixels[i * 4 + k] = Math.round(Math.min(1, Math.max(0, data[i * 3 + k] / RANGE / 2 + 0.5)) * 255);
    }
    pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

/** The specks: graphite tones, some warmer or cooler, and a rare hint of copper. */
export function fineTile(): Uint8Array {
  const { warmth, copper } = config.space;
  const random = sequence(7);
  const data = new Float32Array(FINE * FINE * 3);
  const count = (FINE / SPECK) ** 2;
  scatter(data, FINE, count, SPECK, random, () => {
    const tone = random() * 2 - 1;
    const warm = (random() * 2 - 1) * warmth;
    return [tone + warm, tone, tone - warm];
  });
  level(data);
  scatter(data, FINE, count * copper, SPECK, random, () => [4.5, 2, 0.4]);
  return encode(data);
}

/** Very soft, larger changes in tone. These are what make the bending readable. */
export function broadTile(): Uint8Array {
  const random = sequence(11);
  const data = new Float32Array(BROAD * BROAD * 3);
  for (const [width, strength] of [[4, 0.8], [9, 0.8], [26, 0.7]]) {
    scatter(data, BROAD, (BROAD / width) ** 2 * 1.5, width, random, () => {
      const tone = (random() * 2 - 1) * strength;
      return [tone, tone, tone];
    });
  }
  level(data);
  return encode(data);
}
