// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const gazetteer = { kinds: ['Populated Place'], counties: ['Inyo'], places: [['Lone Pine', 0, 0, -118.0629, 36.606]] };
let onChoose: ReturnType<typeof vi.fn>;
let input: HTMLInputElement;
const press = (key: string) => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('navigator', { onLine: false });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(gazetteer))));
  Element.prototype.scrollIntoView = () => {};
  onChoose = vi.fn();
  const { createSearchBox } = await import('../src/ui/searchBox.ts');
  document.body.replaceChildren(createSearchBox(onChoose as any));
  input = document.querySelector('input')!;
});
afterEach(() => vi.unstubAllGlobals());

test('offline, Enter on coordinates chooses them', async () => {
  input.value = '34.0522, -118.2437';
  press('Enter');
  await vi.waitFor(() => expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ lngLat: [-118.2437, 34.0522] })));
});

test('offline, Enter highlights the first place and a second Enter chooses it', async () => {
  input.value = 'lone pine';
  press('Enter');
  await vi.waitFor(() => expect(document.querySelector('[aria-selected=true]')?.textContent).toContain('Lone Pine'));
  press('Enter');
  expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ label: 'Lone Pine' }));
});

test('coordinates outside California show the reason', async () => {
  input.value = '40.7, -74.0';
  press('Enter');
  await vi.waitFor(() => expect(document.querySelector('[role=status]')!.textContent).toMatch(/outside California/));
  expect(onChoose).not.toHaveBeenCalled();
});
