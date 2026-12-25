import { config } from './config';

const SCROLL_KEYS = new Set([' ', 'Enter', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End']);
const START_KEYS = new Set([' ', 'Enter', 'ArrowDown', 'PageDown']);

/**
 * Holds the page still while the intro runs. While held, wheel, touch and
 * scroll keys do nothing except call `onGesture`.
 */
export function createLock(onGesture: () => void) {
  const { quietSeconds, longestWait, swipe } = config.playback;
  const root = document.documentElement;
  let held = false;
  /** When the last leftover momentum must be over. 0 until release is asked for. */
  let deadline = 0;
  let timer = 0;
  let touching = false;
  let touchStart = { x: 0, y: 0 };
  /** Recent strength of the wheel, which only fades. A rise means a new push. */
  let level = 0;

  function open(): void {
    held = false;
    deadline = 0;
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

  addEventListener(
    'wheel',
    (e) => {
      // Ctrl + wheel is zoom, including a trackpad pinch.
      if (!held || e.ctrlKey) return;
      const strength = Math.max(Math.abs(e.deltaY), Math.abs(e.deltaX)) * (e.deltaMode ? 40 : 1);
      if (deadline) {
        const pushed = strength > level * 1.3 + 12;
        if (pushed || performance.now() > deadline) return open();
        waitForQuiet();
      }
      level = Math.max(strength, level * 0.92);
      e.preventDefault();
      if (strength > 0) onGesture();
    },
    { passive: false },
  );

  addEventListener(
    'touchstart',
    (e) => {
      touching = true;
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      // Two fingers zoom.
      if (!held || e.touches.length > 1) return;
      if (e.cancelable) e.preventDefault();
      const { clientX, clientY } = e.touches[0];
      if (Math.hypot(clientX - touchStart.x, clientY - touchStart.y) > swipe) onGesture();
    },
    { passive: false },
  );
  for (const type of ['touchend', 'touchcancel'] as const) {
    addEventListener(type, (e) => {
      touching = e.touches.length > 0;
      if (held && deadline && !touching) waitForQuiet();
    });
  }

  addEventListener('keydown', (e) => {
    if (!held || e.ctrlKey || e.metaKey || e.altKey || !SCROLL_KEYS.has(e.key)) return;
    // Let a focused button work, but not from a key that was already held down.
    const onButton = (e.target as Element).closest?.('button') && (e.key === ' ' || e.key === 'Enter');
    if (onButton && !e.repeat) return;
    e.preventDefault();
    if (deadline) waitForQuiet();
    if (START_KEYS.has(e.key) && !e.repeat) onGesture();
  });

  return {
    hold(): void {
      held = true;
      deadline = 0;
      level = 0;
      clearTimeout(timer);
      // Where scrollbars take up room, keep that room so nothing shifts sideways.
      if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
      root.classList.add('locked');
      scrollTo({ top: 0, behavior: 'instant' });
    },
    /** Let go as soon as any leftover momentum has died down. */
    release(): void {
      if (!held || deadline) return;
      deadline = performance.now() + longestWait * 1000;
      waitForQuiet();
    },
    /** Let go at once. */
    open,
  };
}
