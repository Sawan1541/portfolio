/** The main tuning values for the intro. Times are in seconds unless noted. */
export const config = {
  color: {
    bone: '#e6e0d4',
    copper: '#b5794f',
  },

  /**
   * The pacing, in three parts. The lengths are in seconds and add up to the
   * total running time (7.5 s here). The pace is one smooth curve across all
   * three, so changing a length never puts a jump where two parts meet.
   */
  pacing: {
    /** The first circles arrive one at a time, at an even, unhurried pace. */
    slowStart: 2.2,
    /** The rest join, quicker and quicker. */
    fasterMiddle: 3.3,
    /** The last details settle, the name rests, then it moves to its place. */
    slowEnd: 2,

    /**
     * How many circles get the slow start. The first is already there when the
     * page opens, so 3 means two more arrive. Fewer circles get longer each.
     */
    slowCircles: 3,

    /** How the slow end is divided, as shares of it. The rest is the move. */
    details: 0.2,
    hold: 0.1,
  },

  /**
   * Scrolling up at the top plays the same timeline backwards, frame for frame.
   * This is how long that takes. Keep it equal to the three parts of `pacing`
   * added together to make it an exact mirror in time as well.
   */
  reverseSeconds: 7.5,

  input: {
    /** Distance, in px, that counts as a scroll or swipe. */
    travelNeeded: 8,
    /**
     * A scroll only starts the animation, either way, after a pause this long.
     * Raise it if momentum ever sets it off. Lower it if it feels unresponsive.
     */
    separateSeconds: 0.4,
    /** After the end, scrolling unlocks once the wheel is quiet for this long. */
    quietSeconds: 0.16,
    /** Leftover momentum never keeps the page locked for longer than this. */
    longestWait: 1.8,
  },

  /** Points sampled along the name, and how many circles redraw it. */
  samples: 2048,
  circles: 300,

  opening: {
    /** Radius of the first circle, as a share of the shorter screen side. */
    radius: 0.24,
    /** Pace of the first circle while the page waits. */
    secondsPerTurn: 26,
    /** After a reverse the circle is turning backwards. Time to ease it round. */
    turnaround: 1.5,
  },

  pen: {
    /**
     * Times the pen goes round the whole path. The last lap writes the name.
     * It rests a little short of a full turn, on the faint way back under the
     * name, so the newest ink never meets the oldest in plain sight.
     */
    turns: 1.98,
    /**
     * How long the pen takes to reach full speed, and to come to rest, as shares
     * of the total time. The slow start keeps the first circles easy to follow.
     * The slower rest lets the pen take care over the name.
     */
    speedUp: 0.4,
    slowDown: 0.92,
    /**
     * How much the pen slows in curves, as a hand does. 0 is a constant speed.
     * At 1, a letter-sized curve takes twice as long as a straight.
     */
    curveSlowing: 0.8,
    /**
     * Softens the pen's sharpest reversals, in points along the path. It keeps
     * the circles' ripple out of the curves. Too much rounds off the letters.
     */
    cornering: 3,
    /** Speed of lifted moves compared with writing. */
    liftedSpeed: 1.7,
    dotRadius: 2.6,
  },

  ink: {
    /** Line width in px: at slow and at fast pen speeds. */
    slowWidth: 2.3,
    fastWidth: 0.95,
    /** Pen speeds that give those widths. 1 is the pen's average speed. */
    slowSpeed: 0.2,
    fastSpeed: 1.9,
    /** Evens out the width along the line, as a share of the whole path. */
    smoothing: 0.004,
    /** Width multiplier once the name is small, in its place on the page. */
    settledWidth: 0.72,

    /** Time for fresh copper ink to cool to bone. */
    coolSeconds: 0.85,

    /** Extra width, in px, where the pen turns sharply. */
    poolWidth: 0.55,
    /** Turn, in degrees, where pooling starts and where it is fullest. */
    poolFrom: 35,
    poolFull: 130,
    /** Time a pool takes to spread after the pen has passed. */
    poolSeconds: 0.4,

    /** Trail length at the opening, in turns. It grows to one full turn. */
    openingTrail: 0.42,
    openingAlpha: 0.45,
    nameAlpha: 0.95,
    /** Strength of the joins between letters in the finished name. */
    joinAlpha: 0.07,
    /** Strength of the underline: the pen's way back from the e to the S. */
    underlineAlpha: 0.11,
    /** Width of lifted moves compared with written ones. */
    liftedWidth: 0.6,
  },

  chain: {
    hairline: 0.7,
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
} as const;
