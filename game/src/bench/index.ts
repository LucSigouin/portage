/**
 * The bench in the browser: `?bench=1` on the dev server, or on a build made with `VITE_PORTAGE_BENCH=1`. `main.ts`
 * loads this file by a lazy import behind that test, so a normal build holds none of it.
 *
 * It puts `window.__bench` on the page (every verb of `bench.ts`, each returning plain JSON), the panel for Luc (key
 * Backquote, the one left of 1) and the mark (key Backslash): his one line, `state()` and a picture of the frame,
 * saved through the dev server's `/__bench/mark` (`vite.config.ts`).
 */
import type { App } from '../client/app.ts';
import type { WorldView } from '../client/contracts.ts';
import { Bench, BENCH_VERBS, screenShown } from './bench.ts';
import type { BenchLook } from './bench.ts';
import { createPanel } from './panel.ts';
import { MARK_ROUTE } from './marks.ts';

export interface BenchPage {
  app: App;
  worldView: WorldView;
  worldElement: HTMLElement;
  interfaceElement: HTMLElement;
}

/** The look's animals handle (`look/animals/index.ts` leaves it on `globalThis`). */
interface AnimalsHandle {
  calm: boolean;
  probe(): { list: { id: string; kind: string; x: number; z: number }[] };
}

/** The keys: one the game does not use for the panel, one for the mark. */
export const PANEL_KEY = 'Backquote';
export const MARK_KEY = 'Backslash';

const nextFrame = (): Promise<void> => new Promise((resolve) => {
  // A hidden tab gets no frames: a timer stands in.
  const timer = window.setTimeout(resolve, 120);
  window.requestAnimationFrame(() => {
    window.clearTimeout(timer);
    resolve();
  });
});

export function installBench(page: BenchPage): Bench {
  const errors: string[] = [];
  const consoleError = console.error.bind(console);
  console.error = (...parts: unknown[]) => {
    errors.push(parts.map((part) => (part instanceof Error ? part.message : String(part))).join(' ').slice(0, 400));
    consoleError(...parts);
  };
  window.addEventListener('error', (event) => errors.push(`page error: ${event.message}`));
  window.addEventListener('unhandledrejection', (event) => errors.push(`unhandled: ${String(event.reason)}`));

  const renderer = (page.worldView as unknown as { renderer?: { getContext(): WebGLRenderingContext } }).renderer;
  const bench = new Bench({
    app: page.app,
    look: page.worldView as unknown as BenchLook,
    errors,
    now: () => performance.now(),
    waitFrames: async (count) => {
      for (let frame = 0; frame < count; frame += 1) await nextFrame();
    },
    setHudShown: (shown) => {
      page.interfaceElement.style.visibility = shown ? '' : 'hidden';
    },
    animals: () => {
      const handle = (globalThis as { portageAnimals?: AnimalsHandle }).portageAnimals;
      if (!handle) return null;
      return {
        seen: handle.probe().list.map((animal) => ({ id: animal.id, kind: animal.kind, x: animal.x, z: animal.z })),
        setCalm: (calm) => {
          handle.calm = calm;
        },
      };
    },
    finishDrawing: renderer ? () => renderer.getContext().finish() : undefined,
  });

  /** A picture of the world as the screen shows it now: drawn afresh and read in the same task. */
  const picture = (): string => {
    const canvas = page.worldElement.querySelector('canvas');
    if (!canvas) return '';
    page.app.frame(0);
    return canvas.toDataURL('image/jpeg', 0.86);
  };

  /** Save a mark: the note, the moment as text and the picture, through the dev server. */
  const mark = async (note: string): Promise<Record<string, unknown>> => {
    const body = JSON.stringify({ note, state: bench.state(), picture: picture(), address: window.location.href, at: new Date().toISOString() });
    const response = await fetch(MARK_ROUTE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    if (!response.ok) return { ok: false, status: response.status, reason: await response.text() };
    return (await response.json()) as Record<string, unknown>;
  };

  const facade: Record<string, unknown> = { ready: true, verbs: [...BENCH_VERBS, 'mark', 'picture'], mark, picture };
  for (const verb of BENCH_VERBS) facade[verb] = (...args: unknown[]) => bench.call(verb, args);
  // Whether a screen (list().screens) shows now, read from state() the way open() reads it: the atlas checks with it.
  facade.shows = (screen: string) => screenShown(screen, (bench.state() as { screen: Record<string, unknown> }).screen);
  facade.call = (verb: string, args: unknown[] = []) => (verb === 'mark' ? mark(String(args[0] ?? '')) : bench.call(verb, args));
  (window as unknown as { __bench: unknown }).__bench = facade;

  createPanel({ bench, mark, panelKey: PANEL_KEY, markKey: MARK_KEY, shown: new URLSearchParams(window.location.search).get('panel') === '1' });
  return bench;
}
