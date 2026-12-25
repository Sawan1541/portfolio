import { config } from './config';

/** 1 scrolls down the page, -1 scrolls up. */
export type Direction = 1 | -1;

/** How quickly the measured strength follows the wheel, in ms. */
const FOLLOW = 40;

/**
 * Mouse wheels turn in notches, which are pushes by hand and have no momentum.
 * Browsers report them in steps of 120, while trackpads report any amount.
 */
function isNotch(e: WheelEvent): boolean {
  const { wheelDeltaY = 0 } = e as WheelEvent & { wheelDeltaY?: number };
  if (e.deltaMode !== 0) return true;
  return wheelDeltaY !== 0 && wheelDeltaY % 120 === 0 && wheelDeltaY !== e.deltaY * -3;
}

/**
 * Tells a new push of the wheel or trackpad from the fading momentum of an old one.
 * Momentum keeps its direction and only gets weaker, so turning round, or getting
 * stronger, is a new push. No amount of earlier scrolling delays that.
 */
export function createMomentum() {
  const { pauseSeconds, notchPauseSeconds, travelNeeded, rise, riseBy } = config.input;
  let way: Direction = 1;
  /** Strength in px per ms, and the weakest it has been since it was spent. */
  let speed = 0;
  let weakest = 0;
  let last = -Infinity;
  /**
   * Whether everything since the last pause or turn came in notches. A trackpad
   * can hit the size of a notch by chance, but not every time.
   */
  let notched = false;
  /** Travel against the current direction. A stray px or two is not a turn. */
  let against = 0;
  let spent = false;
  let travel = 0;

  function begin(): void {
    spent = false;
    travel = 0;
  }

  return {
    get way() {
      return way;
    },
    /** Whether what is arriving is left over from a push already dealt with. */
    get spent() {
      return spent;
    },
    /** How far the current new push has gone, in px. */
    get travel() {
      return travel;
    },

    /** Whatever is under way now has been dealt with. Only a new push counts. */
    spend(): void {
      spent = true;
      weakest = speed;
      against = 0;
      travel = 0;
    },

    /**
     * Take in one wheel event, with its vertical distance in px. If `eager`, every
     * turn of a mouse wheel is a new push. Otherwise it has to pause first.
     */
    add(e: WheelEvent, delta: number, eager: boolean): void {
      const now = e.timeStamp;
      const gap = Math.max(now - last, 1);
      const size = Math.abs(delta);
      const direction = delta > 0 ? 1 : -1;
      const notch = isNotch(e);
      const paused = gap >= (notch ? notchPauseSeconds : pauseSeconds) * 1000;
      last = now;

      if (direction !== way && !paused) {
        against += size;
        if (against < travelNeeded) return;
        way = direction;
        notched = notch;
        begin();
        travel = against;
        against = speed = weakest = 0;
        return;
      }
      if (paused) {
        way = direction;
        speed = weakest = 0;
        notched = true;
        begin();
      }
      notched &&= notch;
      against = 0;
      speed += (size / Math.max(gap, 8) - speed) * (1 - Math.exp(-gap / FOLLOW));

      if (spent) {
        if (notched ? eager : speed > weakest * rise + riseBy) begin();
        weakest = Math.min(weakest, speed);
      }
      if (!spent) travel += size;
    },
  };
}
