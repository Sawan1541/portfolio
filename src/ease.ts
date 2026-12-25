export const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const easings = {
  linear: (t: number) => t,
  soft: (t: number) => t * t * (3 - 2 * t),
  smooth: (t: number) => t * t * t * (t * (t * 6 - 15) + 10),
};

/** Eased 0 to 1 as v goes from a to b, flat at both ends. */
export const ramp = (a: number, b: number, v: number) => easings.smooth(clamp((v - a) / (b - a)));
