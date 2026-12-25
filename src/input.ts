import { config } from './config';

/** 1 scrolls down the page, -1 scrolls up. */
export type Direction = 1 | -1;

const DOWN_KEYS = new Set([' ', 'Enter', 'ArrowDown', 'PageDown']);
const UP_KEYS = new Set(['ArrowUp', 'PageUp']);
const OTHER_KEYS = new Set(['Home', 'End']);
const CONTROLS = 'a, button, input, select, textarea, [contenteditable]';

/**
 * busy:    the animation is running: the page is held and input is ignored
 * resting: the opening frame: the page is held, but a new scroll counts
 * closing: held until leftover momentum has died down
 * open:    the page scrolls as usual, and a new scroll counts at the very top
 */
type State = 'busy' | 'resting' | 'closing' | 'open';

/**
 * Holds the page still while the intro needs it, and reports deliberate scrolls.
 * A scroll only counts if it starts after a pause, with the page already at rest
 * at the top. Momentum, or a scroll that began elsewhere, never does.
 */
export function createInput(wants: (direction: Direction) => boolean, onScroll: (direction: Direction) => void) {
  const { quietSeconds, longestWait, separateSeconds, travelNeeded } = config.input;
  const root = document.documentElement;
  let state: State = 'open';

  /** When input last arrived, and when the page last moved. */
  let lastInput = -Infinity;
  let lastMoved = -Infinity;
  /** Whether the current wheel or touch gesture may still count, and its travel. */
  let live = false;
  let travel = 0;

  let touching = false;
  let touchStart = { x: 0, y: 0 };
  let timer = 0;
  let deadline = 0;
  /** Recent strength of the wheel, which only fades. A rise means a new push. */
  let level = 0;

  const separate = () => performance.now() - lastInput >= separateSeconds * 1000;
  const listening = () => state === 'resting' || (state === 'open' && scrollY <= 0);
  /** Could a gesture starting now be a new, deliberate one? */
  const fresh = () => listening() && separate() && performance.now() - lastMoved >= separateSeconds * 1000;

  function open(): void {
    state = 'open';
    clearTimeout(timer);
    root.classList.remove('locked');
  }

  function waitForQuiet(): void {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      // A finger still on the screen would drag the page, so wait for it.
      if (!touching) open();
    }, quietSeconds * 1000);
  }

  /** Report the current gesture, once, when it has gone far enough. */
  function report(): void {
    if (!live || Math.abs(travel) < travelNeeded) return;
    live = false;
    const direction = travel > 0 ? 1 : -1;
    if (wants(direction)) onScroll(direction);
  }

  addEventListener(
    'scroll',
    () => {
      lastMoved = performance.now();
      live = false;
    },
    { passive: true },
  );

  addEventListener(
    'wheel',
    (e) => {
      // Ctrl + wheel is zoom, including a trackpad pinch.
      if (e.ctrlKey) return;
      const unit = e.deltaMode ? 40 : 1;
      const strength = Math.max(Math.abs(e.deltaY), Math.abs(e.deltaX)) * unit;
      if (separate()) {
        live = fresh();
        travel = 0;
      }
      lastInput = performance.now();

      if (state === 'closing') {
        const pushed = strength > level * 1.3 + 12;
        if (pushed || lastInput > deadline) return open();
        waitForQuiet();
      }
      level = Math.max(strength, level * 0.92);

      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) travel += e.deltaY * unit;
      if (state !== 'open' || (live && travel < 0 && wants(-1))) e.preventDefault();
      report();
    },
    { passive: false },
  );

  addEventListener(
    'touchstart',
    (e) => {
      touching = true;
      live = e.touches.length === 1 && fresh();
      travel = 0;
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      // Two fingers zoom.
      if (e.touches.length > 1) return;
      lastInput = performance.now();
      const { clientX, clientY } = e.touches[0];
      const [x, y] = [touchStart.x - clientX, touchStart.y - clientY];
      travel = Math.abs(y) > Math.abs(x) ? y : 0;
      // At the top, this also stops a phone pulling to refresh.
      const taken = state !== 'open' || (live && travel < 0 && wants(-1));
      if (taken && e.cancelable) e.preventDefault();
      report();
    },
    { passive: false },
  );
  for (const type of ['touchend', 'touchcancel'] as const) {
    addEventListener(type, (e) => {
      touching = e.touches.length > 0;
      live = false;
      if (state === 'closing' && !touching) waitForQuiet();
    });
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const direction = DOWN_KEYS.has(e.key) ? 1 : UP_KEYS.has(e.key) ? -1 : 0;
    if (!direction && !OTHER_KEYS.has(e.key)) return;
    // Leave keys alone while they are being used on a control.
    if ((e.target as Element).closest?.(CONTROLS)) return;
    const counts = direction !== 0 && !e.repeat && fresh() && wants(direction);
    lastInput = performance.now();
    if (state !== 'open' || counts) e.preventDefault();
    if (state === 'closing') waitForQuiet();
    if (counts) onScroll(direction);
  });

  function hold(next: 'busy' | 'resting'): void {
    clearTimeout(timer);
    state = next;
    live = false;
    // Where scrollbars take up room, keep that room so nothing shifts sideways.
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    root.classList.add('locked');
    if (scrollY !== 0) scrollTo({ top: 0, behavior: 'instant' });
  }

  return {
    /** Hold the page and ignore input. */
    ignore: () => hold('busy'),
    /** Hold the page and wait for a new scroll. */
    listen: () => hold('resting'),
    /** Let the page scroll again, once leftover momentum has died down. */
    release(): void {
      if (state === 'open' || state === 'closing') return;
      state = 'closing';
      deadline = performance.now() + longestWait * 1000;
      waitForQuiet();
    },
  };
}
