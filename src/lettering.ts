import { config } from './config';

/** If the font takes longer than this, in ms, the words appear in the system font. */
const FONT_WAIT = 3500;

/**
 * Sets the font and line SCROLL and SKIP share. They wait for it before they first fade in, so
 * they never change font in view. If it can't load in time, the browser settles on
 * the system font.
 */
export function setLettering(root: HTMLElement): void {
  const { font, weight, bottom } = config.lettering;
  root.style.setProperty('--font', font);
  root.style.setProperty('--weight', `${weight}`);
  root.style.setProperty('--bottom', bottom);
  Promise.race([
    document.fonts.load(`${weight} 1em ${font}`).catch(() => {}),
    new Promise((done) => setTimeout(done, FONT_WAIT)),
  ]).then(() => root.classList.add('lettered'));
}
