// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { saveForOffline } from '../src/offline.ts';

class Worker extends EventTarget {
  state; postMessage = vi.fn();
  constructor(state: string) { super(); this.state = state; }
  become(state: string) { this.state = state; this.dispatchEvent(new Event('statechange')); }
}

/** A browser that has one version open and another waiting. newer: what a last look for updates finds. */
async function open(newer?: Worker) {
  const waiting = new Worker('installed');
  const registration = Object.assign(new EventTarget(), {
    active: new Worker('activated'), waiting: waiting as Worker | null, installing: null as Worker | null,
    update: vi.fn(async () => { if (newer) registration.installing = newer; }),
  });
  vi.stubGlobal('navigator', { serviceWorker: Object.assign(new EventTarget(), { controller: {}, register: async () => registration }) });
  const buttons: (() => void)[] = [];
  saveForOffline(() => {}, (reload) => buttons.push(reload));
  await vi.waitFor(() => expect(buttons.length).toBeGreaterThan(0));
  return { waiting, registration, reload: buttons[0] };
}
const settle = () => new Promise((resolve) => setTimeout(resolve));

test('Reload switches to the version that waits, with no connection too', async () => {
  const { waiting, registration, reload } = await open();
  registration.update.mockRejectedValue(new Error('offline'));
  reload();
  await vi.waitFor(() => expect(waiting.postMessage).toHaveBeenCalledWith('update'));
});

test('Reload switches to the newest version, also where one came out after the button appeared', async () => {
  const newest = new Worker('installing');
  const { waiting, registration, reload } = await open(newest);
  reload();
  await settle();
  expect(waiting.postMessage).not.toHaveBeenCalled(); // not to the one about to be replaced
  Object.assign(registration, { waiting: newest, installing: null });
  newest.become('installed');
  await vi.waitFor(() => expect(newest.postMessage).toHaveBeenCalledWith('update'));
  expect(waiting.postMessage).not.toHaveBeenCalled();
});

test('a newer version that does not arrive whole leaves the one that waits', async () => {
  const broken = new Worker('installing');
  const { waiting, registration, reload } = await open(broken);
  reload();
  await settle();
  registration.installing = null;
  broken.become('redundant');
  await vi.waitFor(() => expect(waiting.postMessage).toHaveBeenCalledWith('update'));
});
