import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadingStep } from '../src/loading.ts';

/** The early HTML card exists before any of the game's UI is mounted. */
function page({ pending = false, lobby = true } = {}) {
  const dataset: Record<string, string> = { progress: '22' };
  const events: string[] = [];
  const values: number[] = [];
  const fills: number[] = [];
  let present = true;
  let watching = false;
  let onClassChange: (() => void) | null = null;
  const card = {
    dataset,
    style: { setProperty: (key: string, value: string) => { if (key === '--progress') fills.push(Number(value)); } },
    querySelector: () => ({
      setAttribute: (key: string, value: string) => { if (key === 'aria-valuenow') values.push(Number(value)); },
    }),
    dispatchEvent: (event: Event) => {
      if (event.type === 'portage-boot') events.push(dataset.step);
    },
    remove: () => { present = false; },
  };
  const menu = {
    inert: false,
    classList: { contains: () => pending },
    querySelector: () => lobby ? {} : null,
  };
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', {
    getElementById: (id: string) => id === 'interface' ? menu : id === 'loading' && present ? card : null,
    querySelector: () => pending ? menu : null,
  });
  vi.stubGlobal('MutationObserver', class {
    constructor(callback: () => void) { onClassChange = callback; }
    observe() { watching = true; }
    disconnect() { watching = false; }
  });
  return {
    events, values, fills, menu,
    present: () => present,
    watching: () => watching,
    fontPending: (value: boolean) => { pending = value; onClassChange?.(); },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('Kettle Lake boot card', () => {
  it('keeps keys off the hidden lobby, preserves native retry, and frees the menu on ready', () => {
    const boot = page();
    loadingStep('code');
    const lobby = vi.fn();
    window.addEventListener('keydown', lobby, true);
    expect(boot.menu.inert).toBe(true);
    expect(window.dispatchEvent(new Event('keydown', { cancelable: true }))).toBe(true);
    expect(lobby).not.toHaveBeenCalled();
    loadingStep('ready');
    expect(boot.menu.inert).toBe(false);
    window.dispatchEvent(new Event('keydown'));
    expect(lobby).toHaveBeenCalledTimes(1);
  });

  it('tracks completed work once, never reverses and releases synchronously on ready', () => {
    const boot = page();
    for (const stage of ['code', 'world', 'interface', 'code', 'frame', 'frame'] as const) loadingStep(stage);
    expect(boot.events).toEqual(['code', 'world', 'interface', 'frame']);
    expect(boot.values.every((value, i) => value > (boot.values[i - 1] ?? 22) && value < 100)).toBe(true);
    expect(boot.present()).toBe(true);
    loadingStep('ready');
    expect(boot.present()).toBe(false);
    expect(boot.values.at(-1)).toBe(100);
    expect(boot.fills).toEqual(boot.values.map(value => value / 100));
    loadingStep('failed');
    expect(boot.events.at(-1)).toBe('ready');
  });

  it('waits only while the menu is still hiding its buttons', () => {
    const boot = page({ pending: true });
    loadingStep('frame');
    loadingStep('ready');
    boot.fontPending(true);
    expect(boot.present()).toBe(true);
    expect(boot.watching()).toBe(true);
    expect(boot.values.at(-1)).toBeLessThan(100);
    boot.fontPending(false);
    expect(boot.present()).toBe(false);
    expect(boot.watching()).toBe(false);
    expect(boot.events.at(-1)).toBe('ready');
  });

  it('does not hold a staged game for the lobby fonts', () => {
    const boot = page({ pending: true, lobby: false });
    loadingStep('ready');
    expect(boot.present()).toBe(false);
    expect(boot.watching()).toBe(false);
  });

  it('reports a failure without claiming progress or removing the retry link', () => {
    const boot = page();
    loadingStep('code');
    loadingStep('failed');
    expect(boot.events).toEqual(['code', 'failed']);
    expect(boot.values).toHaveLength(1);
    expect(boot.present()).toBe(true);
  });
});
