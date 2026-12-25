/** The main tuning values for the intro. */
export const config = {
  color: {
    bone: '#e6e0d4',
    copper: '#b5794f',
  },

  /** Length of the intro, in screens of scrolling. */
  scrollScreens: 8,
  /** How softly the drawing catches up with the scroll, in ms. 0 is immediate. */
  scrollSoftness: 90,

  /** Points sampled along the name, and how many circles redraw it. */
  samples: 2048,
  circles: 300,

  /** Portions of the scroll, 0 to 1. The rest between them is a short hold. */
  timeline: {
    buildEnd: 0.76,
    endingStart: 0.8,
  },

  opening: {
    /** Radius of the first circle, as a share of the shorter screen side. */
    radius: 0.24,
    secondsPerTurn: 26,
  },

  pen: {
    /** Times the pen goes round the whole path while the name builds. */
    turns: 3,
    /** Further drift during the ending, in turns. */
    endingDrift: 0.12,
    dotRadius: 2.6,
  },

  line: {
    name: 1.35,
    hairline: 0.7,
    /** Trail length at the opening, in turns. It grows to one full turn. */
    openingTrail: 0.42,
    openingAlpha: 0.45,
    nameAlpha: 0.95,
    /** Strength of pen-up moves in the finished name. */
    penUpAlpha: 0.13,
    circleAlpha: 0.42,
    /** Circles smaller than this, in px, are drawn fainter. */
    fullCircleRadius: 14,
    armAlpha: 0.3,
  },

  /** Size of the name mid-screen. */
  name: { widthShare: 0.84, heightShare: 0.42, maxWidth: 1120 },
  /** Size of the name once it reaches the header, in px. */
  header: { width: 210, maxWidthShare: 0.5 },

  orbits: {
    /** Radii, as shares of the shorter screen side. One orbit per entry. */
    radii: [0.13, 0.23, 0.33, 0.43],
    alpha: 0.3,
    /** How many circles visibly spread out. The rest fade in place. */
    spread: 32,
  },

  grain: { size: 192, alpha: 0.055 },
  /** Cap on canvas resolution, to keep phones smooth. */
  maxPixelRatio: 2,
};
