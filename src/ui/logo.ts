import logo from '../../brand/opencamp-logo.svg';
import mark from '../../brand/opencamp-mark.svg';
import { el } from './el.ts';

/** On phones only the mark, so that the search box keeps its room. */
export function createLogo(onClick: () => void): HTMLElement {
  const picture = el('picture', {}, el('source', { media: '(max-width: 699px)', srcset: mark }), el('img', { src: logo, alt: 'OpenCamp: California Edition' }));
  return el('button', { type: 'button', id: 'logo', title: 'Show all of California', onclick: onClick }, picture);
}
