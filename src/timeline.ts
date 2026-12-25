import { config } from './config';
import { clamp, easings } from './ease';

const { slowStart, fasterMiddle, slowEnd, slowCircles, details, hold } = config.pacing;

export const totalSeconds = slowStart + fasterMiddle + slowEnd;

/** When the name is complete, and when it starts to move to its place. */
export const complete = slowStart + fasterMiddle + slowEnd * details;
const leave = complete + slowEnd * hold;

/** Share of the slow start in which the first circle gathers pace. */
const GATHER = 0.25;

/** Area under a gentle 0 to 1 rise lasting `span`, up to time t. 1 after it. */
function risen(t: number, span: number): number {
  const x = clamp(t / span);
  return span * (x * x * x - (x * x * x * x) / 2) + Math.max(0, t - span);
}

/**
 * Circles are added along a scale that counts one by one for the slow circles,
 * then multiplies, since later circles are ever smaller. Distance along it:
 */
const slow = Math.max(slowCircles, 1);
const goal = slow - 1 + slow * Math.log(config.circles / slow);

// The pace along that scale: an even rate for the slow start, a second rate that
// swells through the middle, and both easing to nothing as the last details
// settle. Each piece starts and ends flat, so the pace never jumps. The rates
// are what it takes to be at `slow` after the slow start, and at `goal` by the end.
const evenBy = (t: number) => risen(t, slowStart * GATHER);
const settling = complete - slowStart - fasterMiddle;
const evenRate = (slow - 1) / evenBy(slowStart);
const swellRate = (goal - evenRate * (evenBy(slowStart + fasterMiddle) + settling / 2)) / ((fasterMiddle + settling) / 2);

function distanceAt(time: number): number {
  const t = Math.min(time, slowStart + fasterMiddle);
  const late = clamp((time - slowStart - fasterMiddle) / settling) * settling;
  const coasting = late - risen(late, settling);
  return evenRate * (evenBy(t) + coasting) + swellRate * (risen(Math.max(0, t - slowStart), fasterMiddle) + coasting);
}

/** How many circles there are, counting part of the one arriving. */
function circlesAt(time: number): number {
  const d = distanceAt(time);
  return d < slow - 1 ? 1 + d : slow * Math.exp((d - slow + 1) / slow);
}

export type Moment = {
  /** 0 to 1: from one circle to all of them. */
  build: number;
  /** 0 to 1: the name moving to its place. */
  settle: number;
};

/** The state of the animation, `time` seconds after the start. */
export function momentAt(time: number): Moment {
  const build = time >= complete ? 1 : Math.log(circlesAt(time)) / Math.log(config.circles);
  return { build: clamp(build), settle: easings.smooth(clamp((time - leave) / (totalSeconds - leave))) };
}
