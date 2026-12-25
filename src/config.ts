/** The main tuning values for the intro. Times are in seconds unless noted. */
export const config = {
  color: {
    bone: '#e6e0d4',
    copper: '#b5794f',
  },

  /**
   * The pacing of the first play, in three parts. The lengths are in seconds and add up to the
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
   * The first play takes the full time set by `pacing`. Every play after it, in
   * either direction, is the same animation run at an even rate to last this long.
   */
  replaySeconds: 5.5,

  input: {
    /** Distance, in px, that counts as a scroll or swipe. */
    travelNeeded: 8,
    /**
     * What tells a new push from fading momentum in the same direction: it gets
     * this many times stronger, plus this many px per ms. Raise these if momentum
     * ever sets the animation off. Turning round always counts at once.
     */
    rise: 1.5,
    riseBy: 0.12,
    /** A gap this long also ends the momentum. A mouse wheel has none, so less will do. */
    pauseSeconds: 0.4,
    notchPauseSeconds: 0.2,
    /** Leftover momentum is kept from moving the page for at most this long. */
    longestWait: 1.8,
    /** Scrolling up to the top only plays the intro after a pause this long. */
    separateSeconds: 0.4,
  },

  /** Time the skip button takes to ease to where it is going. */
  skipSeconds: 0.4,
  /**
   * The font and weight of both SCROLL and SKIP. To swap them, put the new file and
   * its license in public/fonts, then update @font-face in style.css, the preload in
   * index.html, and these. A font on the device, like system-ui, needs only these.
   */
  lettering: {
    font: 'Playpen Sans',
    weight: 500,
    /** Size of each word, in px. Below 11, SKIP gets hard to read. */
    scrollSize: 12,
    skipSize: 11,
    /**
     * Distance from the bottom of the screen to the line that SKIP and SCROLL's
     * arrow both stand on: the least, one that grows with the screen, and the most.
     */
    bottom: 'clamp(17px, 2vw + 13px, 33px)',
  },

  /** The word SCROLL on the opening frame, and the arrow under it. */
  hint: {
    /** Strength of the word and arrow. 0 is none, 1 is full. */
    brightness: 0.8,
    /** Height of the arrow, and the space between it and the word, in px. */
    arrowSize: 16,
    arrowGap: 8,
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
    /**
     * How far along the line under the name the copper dot starts to fade, from 0 to 1.
     * It is gone exactly when the line is finished. 0.5 is halfway.
     */
    dotFadeFrom: 0.5,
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

  /**
   * The background: fine graphite grain that never moves by itself. It shows space
   * bending round the circles, and ripples spreading out as they turn.
   */
  space: {
    /** The tone the grain varies around. */
    background: '#1d1e20',
    /** Width of a speck in px. */
    grainSize: 2.6,
    /** How far a typical speck is from the background. 1 is black to white. */
    contrast: 0.017,
    /** The same for the very soft, larger patches. They make the bending readable. */
    softContrast: 0.007,
    /** How much warmer or cooler specks get, as a share of their contrast. */
    warmth: 0.25,
    /** Share of specks with a hint of copper. */
    copper: 0.0007,

    /**
     * Bending strength: how far a circle's pull reaches, in its own radii. The
     * grain forms its longest arcs just inside this distance.
     */
    bending: 1.25,
    /** Softens each centre. Lower squeezes the middle more. Higher smears it. */
    softness: 0.45,
    /** How many of the largest circles bend space. */
    bodies: 5,
    /** The pen tip's own small pull, as a share of the shorter screen side. */
    penBending: 0.04,

    /**
     * Ripple strength: how far the grain is pushed, as a share of the shorter
     * screen side. Too high and the grain folds over itself.
     */
    rippleStrength: 0.02,
    /** The one last ripple, when the name completes. */
    lastRipple: 0.058,
    /** Ripple speed. At 1, a ripple goes from the centre to a corner in a second. */
    rippleSpeed: 0.65,

    /** Bend round the cursor on the intro page. 0 is off. Keep it below 1. */
    cursorStrength: 0.45,
    /** Its size in px, and how long it takes to catch up with the cursor. */
    cursorRadius: 110,
    cursorFollow: 0.14,

    /** Caps on this layer's resolution, to keep it smooth. Touch screens get less. */
    maxPixelRatio: 2,
    touchPixelRatio: 1.5,
  },

  /** The plain grain shown if the browser has no WebGL. */
  grain: { size: 192, alpha: 0.055 },
  /** Cap on canvas resolution, to keep phones smooth. */
  maxPixelRatio: 2,
} as const;
