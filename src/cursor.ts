import { config } from './config';

/** A gentle bend that trails the mouse. Touch never sets it off. */
export function createCursor(wants: () => boolean, onMove: () => void) {
  const at = { x: 0, y: 0, strength: 0 };
  const goal = { x: 0, y: 0, strength: 0 };

  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !wants()) return;
    // Coming from nothing, it swells up where the mouse is.
    if (at.strength === 0) [at.x, at.y] = [event.clientX, event.clientY];
    [goal.x, goal.y, goal.strength] = [event.clientX, event.clientY, 1];
    onMove();
  });
  document.documentElement.addEventListener('pointerleave', () => {
    goal.strength = 0;
    onMove();
  });

  return {
    at,
    /** Ease towards the mouse. Returns false once there is nothing left to do. */
    step(dt: number): boolean {
      if (!wants()) goal.strength = 0;
      const near = 1 - Math.exp(-dt / config.space.cursorFollow);
      at.x += (goal.x - at.x) * near;
      at.y += (goal.y - at.y) * near;
      at.strength += (goal.strength - at.strength) * near;
      const left = Math.max(Math.hypot(goal.x - at.x, goal.y - at.y) / 20, Math.abs(goal.strength - at.strength));
      if (left > 0.002) return true;
      Object.assign(at, goal);
      return false;
    },
  };
}
