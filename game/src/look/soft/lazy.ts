/**
 * `?look=soft` without the soft look in the game's main file: the soft view (`view.ts`, its models and their loader)
 * comes as its own chunk, fetched when asked for. Until it lands, calls are held (mount, sizes, settings, the stage)
 * and frames are skipped; then everything goes to the soft view, as if it had been there from the start.
 */
import type { WorldView } from '../../client/contracts.ts';

type Held = (view: WorldView) => void;

export function lazySoftWorldView(): WorldView {
  let inner: WorldView | null = null;
  const held: Held[] = [];
  const hold = (call: Held): void => {
    if (inner) call(inner);
    else held.push(call);
  };
  // The model table is read and every model loaded before the view is made: the world is dressed as it is built.
  void Promise.all([import('./view.ts'), import('./models.ts').then(({ loadModels }) => loadModels())]).then(([{ SoftWorldView }, library]) => {
    const view = new SoftWorldView(library);
    for (const call of held.splice(0)) call(view);
    inner = view;
  }).catch((error: unknown) => console.error('Portage soft look: could not load', error));
  const waiting: WorldView = {
    mount: (container) => hold((view) => view.mount(container)),
    resize: (width, height, pixelRatio) => hold((view) => view.resize(width, height, pixelRatio)),
    applyGraphicsSettings: (graphics) => hold((view) => view.applyGraphicsSettings(graphics)),
    showStage: (stage) => hold((view) => view.showStage(stage)),
    sync: () => {},
    handleEvents: () => {},
    render: () => {},
    dispose: () => hold((view) => view.dispose()),
  };
  // Until the soft view is there, it is not ready: the bench waits on this before its first picture.
  Object.assign(waiting, { softReady: false });
  // A method asked for is a forwarder that reaches the soft view when called, so a caller that keeps it (the bench
  // wraps sync and render to time them) still reaches the soft view once it lands. What a caller puts on the view
  // (those wrappers) is kept here and served first. The renderer asked for early is a stand-in that reaches the soft
  // view's own (the bench waits for the graphics card through it).
  const placed = new Map<PropertyKey, unknown>();
  const own = (key: PropertyKey): unknown => (inner ? (inner as unknown as Record<PropertyKey, unknown>)[key] : (waiting as unknown as Record<PropertyKey, unknown>)[key]);
  const lateRenderer = {
    getContext: () => (own('renderer') as { getContext(): WebGLRenderingContext } | undefined)?.getContext() ?? ({ finish: () => {} } as unknown as WebGLRenderingContext),
  };
  return new Proxy(waiting, {
    get(_target, key) {
      if (placed.has(key)) return placed.get(key);
      if (key === 'renderer' && !inner) return lateRenderer;
      const value = own(key);
      if (typeof value !== 'function') return value;
      return (...parts: unknown[]) => {
        const now = own(key);
        return typeof now === 'function' ? (now as (...parts: unknown[]) => unknown).apply(inner ?? waiting, parts) : undefined;
      };
    },
    set(_target, key, value) {
      placed.set(key, value);
      return true;
    },
    has(target, key) {
      return placed.has(key) || (inner ? key in inner : key in target);
    },
  });
}
