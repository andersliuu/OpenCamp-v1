import darkMark from '../../brand/opencamp-mark-dark.svg';
import mark from '../../brand/opencamp-mark.svg';
import { el } from './el.ts';

/** The mark, inside the search box. A click shows all of California. */
export function createLogo(onClick: () => void): HTMLElement {
  // One drawing for each theme; colours.css shows the one that fits. Lazy, so that the other is not downloaded.
  const picture = (className: string, src: string) => el('img', { className, src, alt: 'OpenCamp: show all of California', loading: 'lazy' });
  return el('button', { type: 'button', id: 'logo', title: 'Show all of California', onclick: onClick }, picture('on-light', mark), picture('on-dark', darkMark));
}
