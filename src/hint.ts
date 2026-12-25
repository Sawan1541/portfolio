import { config } from './config';

/** The least space, in px, between the circle and the word. */
const CLEAR = 6;
/**
 * On a short screen, the gap to the arrow closes up to this, then the arrow shortens
 * to this, then both drop to this far from the bottom. All in px.
 */
const LEAST = { arrowGap: 4, arrowSize: 8, bottom: 4 };
/** The letters end this far above the bottom of their line, as a share of their size. */
const BELOW_LETTERS = 0.08;

/** The word at the bottom of the opening frame, and its arrow. CSS fades them as one. */
export function createHint(hint: HTMLElement) {
  const { brightness, arrowGap, arrowSize } = config.hint;
  const size = config.lettering.scrollSize;
  const word = hint.querySelector('p')!;
  const set = (name: string, value: string | number) => hint.style.setProperty(`--${name}`, `${value}`);
  set('brightness', brightness);
  let circle = 0;

  /** Stand on the same line as SKIP, but never touch the circle. */
  function fit(): void {
    hint.style.removeProperty('padding-bottom');
    const bottom = parseFloat(getComputedStyle(hint).paddingBottom);
    // The box is the part of the screen that browser bars leave visible.
    const room = hint.clientHeight - circle - CLEAR - size;

    let short = Math.max(0, bottom + arrowSize + arrowGap - room);
    const squeeze = (value: number, least: number) => {
      const cut = Math.min(short, Math.max(0, value - least));
      short -= cut;
      return value - cut;
    };
    const between = squeeze(arrowGap, LEAST.arrowGap);
    const arrow = squeeze(arrowSize, LEAST.arrowSize);
    let foot = squeeze(bottom, LEAST.bottom);
    // Better no arrow than one cut off, and no word than one across the circle.
    const fits = short <= 0;
    if (!fits) foot = Math.min(bottom, room);
    word.hidden = foot < LEAST.bottom;
    hint.style.paddingBottom = `${foot}px`;
    set('arrow-gap', `${fits ? between - size * BELOW_LETTERS : 0}px`);
    set('arrow-size', `${fits ? arrow : 0}px`);
  }

  // A browser bar sliding in or out changes the room there is.
  new ResizeObserver(fit).observe(hint, { box: 'border-box' });

  /** Take in where the circle's lower edge is. */
  return function place(edge: number): void {
    circle = edge;
    fit();
  };
}
