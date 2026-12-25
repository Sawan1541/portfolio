import { config } from './config';
import { createMomentum, type Direction } from './momentum';

const DOWN_KEYS = new Set([' ', 'Enter', 'ArrowDown', 'PageDown']);
const UP_KEYS = new Set(['ArrowUp', 'PageUp']);
const OTHER_KEYS = new Set(['Home', 'End']);
const PRESS_KEYS = new Set([' ', 'Enter']);
const CONTROLS = 'a, button, input, select, textarea, [contenteditable]';
const PRESSED = 'a, button';

const within = (e: Event, selector: string) => e.target instanceof Element && e.target.closest(selector) !== null;

/**
 * busy:    the animation is running: the page is held and input is discarded
 * resting: the opening frame: the page is held, but a new scroll counts
 * open:    the page scrolls as usual, and a new scroll counts at the very top
 */
type State = 'busy' | 'resting' | 'open';

/**
 * Holds the page still while the intro needs it, and reports deliberate scrolls.
 * Input during the animation is only watched, so that whatever is left of it
 * afterwards can be recognised. It never adds to a wait.
 */
export function createInput(wants: (direction: Direction) => boolean, onScroll: (direction: Direction) => void) {
  const { longestWait, separateSeconds, travelNeeded } = config.input;
  const root = document.documentElement;
  const wheel = createMomentum();
  let state: State = 'open';
  /** When the state last changed. */
  let since = -Infinity;

  /**
   * When the page itself last moved, and whether the wheel is still on the scroll
   * that moved it. Arriving at the top that way does not play the intro.
   */
  let lastMoved = -Infinity;
  let lastWheel = -Infinity;
  let scrolling = false;

  /** Whether the current touch may still count, and whether it must not move the page. */
  let touchLive = false;
  let touchHeld = false;
  let touchStart = { x: 0, y: 0 };
  /** A key pressed while the page was held. Its repeats must not move the page. */
  let heldKey = '';

  const settled = () => performance.now() - lastMoved >= separateSeconds * 1000;
  const listening = () => state === 'resting' || (state === 'open' && scrollY <= 0);

  addEventListener(
    'scroll',
    () => {
      if (state !== 'open') return;
      lastMoved = performance.now();
      scrolling = true;
      touchLive = false;
    },
    { passive: true },
  );

  addEventListener(
    'wheel',
    (e) => {
      // Ctrl + wheel is zoom, including a trackpad pinch.
      if (e.ctrlKey) return;
      const delta = e.deltaY * (e.deltaMode ? 40 : 1);
      const vertical = delta !== 0 && Math.abs(e.deltaY) > Math.abs(e.deltaX);
      const now = e.timeStamp;
      if (scrolling && settled() && now - lastWheel >= separateSeconds * 1000) scrolling = false;
      lastWheel = now;
      if (vertical) wheel.add(e, delta, wants(delta > 0 ? 1 : -1));

      // Input from before the end can still be on its way just after it.
      if (state === 'busy' || now < since) {
        wheel.spend();
        return e.preventDefault();
      }
      if (state === 'open' && scrolling) return;

      const counts = vertical && !wheel.spent && wheel.way * delta > 0 && listening() && wants(wheel.way);
      const leftover = wheel.spent && now - since < longestWait * 1000;
      if (state !== 'open' || leftover || counts) e.preventDefault();
      if (counts && wheel.travel >= travelNeeded) onScroll(wheel.way);
    },
    { passive: false },
  );

  addEventListener(
    'touchstart',
    (e) => {
      // A touch that began while the page was held never moves it.
      if (e.touches.length === 1) touchHeld = state !== 'open';
      touchLive = e.touches.length === 1 && listening() && settled() && !within(e, CONTROLS);
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      // Two fingers zoom.
      if (e.touches.length > 1) return;
      const { clientX, clientY } = e.touches[0];
      const [x, y] = [touchStart.x - clientX, touchStart.y - clientY];
      const travel = Math.abs(y) > Math.abs(x) ? y : 0;
      const direction = travel > 0 ? 1 : -1;
      const counts = touchLive && travel !== 0 && wants(direction);
      // At the top, this also stops a phone pulling to refresh.
      if ((state !== 'open' || touchHeld || counts) && e.cancelable) e.preventDefault();
      if (!counts || Math.abs(travel) < travelNeeded) return;
      touchLive = false;
      touchHeld = true;
      onScroll(direction);
    },
    { passive: false },
  );
  for (const type of ['touchend', 'touchcancel'] as const) {
    addEventListener(type, () => (touchLive = false));
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const direction = DOWN_KEYS.has(e.key) ? 1 : UP_KEYS.has(e.key) ? -1 : 0;
    if (!direction && !OTHER_KEYS.has(e.key)) return;
    // Leave keys alone while they are being used on a control. A button only
    // uses the keys that press it, so the others still scroll.
    if (within(e, CONTROLS) && (PRESS_KEYS.has(e.key) || !within(e, PRESSED))) return;
    if (!e.repeat) heldKey = state === 'open' ? '' : e.key;
    const counts = direction !== 0 && !e.repeat && listening() && settled() && wants(direction);
    if (counts) heldKey = e.key;
    if (state !== 'open' || counts || (e.repeat && e.key === heldKey)) e.preventDefault();
    if (counts) onScroll(direction);
  });

  function change(next: State): void {
    state = next;
    since = performance.now();
    // Anything under way now belongs to what came before.
    wheel.spend();
    scrolling = false;
    touchLive = false;
  }

  function hold(next: 'busy' | 'resting'): void {
    change(next);
    // Where scrollbars take up room, keep that room so nothing shifts sideways.
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    root.classList.add('locked');
    if (scrollY !== 0) scrollTo({ top: 0, behavior: 'instant' });
  }

  return {
    /** Hold the page and discard input. */
    ignore: () => hold('busy'),
    /** Hold the page and wait for a new scroll. */
    listen: () => hold('resting'),
    /** Let the page scroll again. Leftover momentum is still kept from moving it. */
    release(): void {
      if (state === 'open') return;
      change('open');
      lastMoved = -Infinity;
      root.classList.remove('locked');
    },
  };
}
