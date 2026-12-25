import { config } from './config';
import { clamp, easings, lerp } from './ease';
import { totalSeconds } from './timeline';

const STEPS = 1200;
const IDLE = 1 / config.opening.secondsPerTurn;
const AVERAGE = config.pen.turns / totalSeconds;

/** For each point on the path, what the pen did when it last passed. */
export type Trail = {
  /** Seconds since the ink was laid. */
  age: Float32Array;
  /** The pen's pace round the path at that moment. 1 is average. */
  pace: Float32Array;
};

export const createTrail = (n: number): Trail => ({ age: new Float32Array(n), pace: new Float32Array(n) });

export type Pen = ReturnType<typeof createPen>;

/**
 * The pen's trip round the path for one play. It leaves `start` at the idle
 * pace, speeds up, and comes to rest exactly at the end of the last turn.
 */
export function createPen(start: number) {
  const { speedUp, slowDown, turns } = config.pen;
  const dt = totalSeconds / STEPS;
  const gain = (t: number) => easings.soft(clamp(t / (speedUp * totalSeconds)));
  const rest = (t: number) => easings.soft(clamp((totalSeconds - t) / (slowDown * totalSeconds)));
  const idle = (t: number) => IDLE * (1 - gain(t));
  const drive = (t: number) => gain(t) * rest(t);

  let [idled, driven] = [0, 0];
  for (let i = 0; i < STEPS; i++) {
    idled += idle((i + 0.5) * dt) * dt;
    driven += drive((i + 0.5) * dt) * dt;
  }
  const speed = (turns - start - idled) / driven;

  // Turns completed, and turns per second, at each step.
  const turn = new Float64Array(STEPS + 1);
  const rate = new Float64Array(STEPS + 1);
  turn[0] = start;
  for (let i = 0; i <= STEPS; i++) {
    rate[i] = idle(i * dt) + speed * drive(i * dt);
    if (i < STEPS) turn[i + 1] = turn[i] + (idle((i + 0.5) * dt) + speed * drive((i + 0.5) * dt)) * dt;
  }

  const turnAt = (time: number) => {
    const s = clamp(time / totalSeconds) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(s));
    return lerp(turn[i], turn[i + 1], s - i);
  };

  return {
    turnAt,
    /** Whether the pen has reached the end of its path. */
    done: (time: number) => turnAt(time) > turns - 1e-9,
    /** Fill in the trail behind the pen. */
    trail(out: Trail, time: number): void {
      const at = turnAt(time);
      const n = out.age.length;
      const head = Math.floor(at * n);
      let i = Math.min(STEPS, Math.ceil(clamp(time / totalSeconds) * STEPS));
      for (let k = 0; k < n; k++) {
        const passed = (head - k) / n;
        const slot = (((head - k) % n) + n) % n;
        if (passed <= start) {
          // Laid down while the page was waiting.
          out.age[slot] = time + (start - passed) / IDLE;
          out.pace[slot] = IDLE / AVERAGE;
          continue;
        }
        while (i > 0 && turn[i - 1] > passed) i--;
        const j = Math.max(1, i);
        const f = clamp((passed - turn[j - 1]) / (turn[j] - turn[j - 1] || 1));
        out.age[slot] = Math.max(0, time - (j - 1 + f) * dt);
        out.pace[slot] = lerp(rate[j - 1], rate[j], f) / AVERAGE;
      }
    },
  };
}
