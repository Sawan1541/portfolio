import { config } from './config';
import { clamp, easings, ramp } from './ease';
import type { Circle } from './path/dft';
import type { createPen } from './pen';
import { complete, momentAt, totalSeconds } from './timeline';

const TAU = Math.PI * 2;
/** How finely the past is sampled, from now back to the oldest ripple on screen. */
export const LAGS = 128;
/** Seconds the last ripple takes to pass. */
const PULSE = 0.5;

/** 1 while the circles are building, easing to 0 as the page settles flat. */
export const bendAt = (time: number) => 1 - ramp(complete - 0.2, totalSeconds - 0.4, time);

/**
 * What left the centre at each moment of the recent past. A ripple travels at a
 * fixed speed, so what is at a given distance now is what the circles were doing
 * that long ago. That makes it a function of the timeline alone, either way.
 *
 * Each sample holds a two-armed spiral as its cos and sin parts, then the last ripple.
 */
export function fillRipples(
  out: Float32Array,
  circles: Circle[],
  pen: ReturnType<typeof createPen>,
  time: number,
  longest: number,
): void {
  const { rippleStrength, lastRipple } = config.space;
  const idle = 1 / config.opening.secondsPerTurn;
  const start = pen.turnAt(0);
  // Before the start the first circle was turning gently, as it does while waiting.
  const turnAt = (t: number) => (t < 0 ? start + t * idle : pen.turnAt(t));
  const calm = bendAt(time);
  const over = 1 - ramp(totalSeconds - 0.4, totalSeconds, time);

  for (let i = 0; i < LAGS; i++) {
    const then = time - (i / (LAGS - 1)) * longest;
    const turn = turnAt(then);
    // 1 is the pen's average pace.
    const pace = ((turnAt(then + 0.01) - turnAt(then - 0.01)) / 0.02) * (totalSeconds / config.pen.turns);
    const amount = Math.pow(config.circles, momentAt(Math.max(then, 0)).build);
    let [cos, sin] = [0, 0];
    circles.forEach(({ freq, radius, phase }, j) => {
      const size = (radius / circles[0].radius) * easings.smooth(clamp(amount - j));
      const angle = 2 * (phase + TAU * freq * turn);
      cos += size * Math.cos(angle);
      sin += size * Math.sin(angle);
    });
    const strength = rippleStrength * pace * calm;
    const passed = clamp((then - complete) / PULSE);
    out[i * 4] = cos * strength;
    out[i * 4 + 1] = sin * strength;
    out[i * 4 + 2] = lastRipple * over * Math.sin(TAU * passed) * Math.sin(Math.PI * passed) ** 2;
  }
}
