import { config } from './config';
import { clamp, easings } from './ease';

export type PhaseName = (typeof config.phases)[number]['name'];
/** How far each phase has got, 0 to 1, with its easing applied. */
export type Phases = Record<PhaseName, number>;

export const totalSeconds = config.phases.reduce((sum, p) => sum + p.seconds, 0);

/** The state of every phase, `time` seconds after the start. */
export function phasesAt(time: number): Phases {
  const out = {} as Phases;
  let start = 0;
  for (const { name, seconds, ease } of config.phases) {
    out[name] = easings[ease](clamp((time - start) / seconds));
    start += seconds;
  }
  return out;
}
