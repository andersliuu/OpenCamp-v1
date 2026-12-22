import logo from '../../brand/opencamp-logo.svg';
import darkLogo from '../../brand/opencamp-logo-dark.svg';
import darkMark from '../../brand/opencamp-mark-dark.svg';
import mark from '../../brand/opencamp-mark.svg';
import { el } from './el.ts';

/** On phones only the mark, so that the search box keeps its room. */
export function createLogo(onClick: () => void): HTMLElement {
  const picture = (className: string, full: string, small: string, alt: string) => el('picture', { className }, el('source', { media: '(max-width: 699px)', srcset: small }), el('img', { src: full, alt, loading: 'lazy' })); // lazy, so the drawing for the other theme is not downloaded
  // One drawing for each theme; style.css shows the one that fits.
  return el('button', { type: 'button', id: 'logo', title: 'Show all of California', onclick: onClick },
    picture('on-light', logo, mark, 'OpenCamp: California Edition'), picture('on-dark', darkLogo, darkMark, 'OpenCamp: California Edition'));
}
