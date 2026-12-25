import { config } from './config';

/** On a short screen the gaps close up to these, in px, then the arrow shortens to this. */
const LEAST = { gap: 6, arrowGap: 4, arrowSize: 8 };
/** The letters end this far above the bottom of their line, as a share of their size. */
const BELOW_LETTERS = 0.08;

/** The word under the first circle, and its arrow. CSS fades them as one. */
export function createHint(hint: HTMLElement) {
  const { size, brightness, gap, arrowGap, arrowSize } = config.hint;
  const set = (name: string, value: string | number) => hint.style.setProperty(`--${name}`, `${value}`);
  set('size', `${size}px`);
  set('brightness', brightness);

  /** Sit under the circle, whose lower edge is at `circle`, clear of the browser's bottom bar. */
  return function place(circle: number): void {
    // CSS makes the box end at the lowest point that is always visible.
    let short = Math.max(0, circle + gap + size + arrowGap + arrowSize - hint.clientHeight);
    const squeeze = (value: number, least: number) => {
      const cut = Math.min(short, Math.max(0, value - least));
      short -= cut;
      return value - cut;
    };
    let above = squeeze(gap, LEAST.gap);
    const between = squeeze(arrowGap, LEAST.arrowGap);
    const arrow = squeeze(arrowSize, LEAST.arrowSize);
    // Better no arrow than one cut off. The word then has the room to itself.
    const fits = short <= 0;
    if (!fits) above = Math.max(LEAST.gap, Math.min(gap, hint.clientHeight - circle - size));
    set('top', `${circle + above}px`);
    set('arrow-gap', `${between - size * BELOW_LETTERS}px`);
    set('arrow-size', `${fits ? arrow : 0}px`);
  };
}
