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
  // Every other ask (the probe, the bench's hooks, the renderer) goes to the soft view once it is there.
  return new Proxy(waiting, {
    get(target, key) {
      if (inner) {
        const value = (inner as unknown as Record<PropertyKey, unknown>)[key];
        return typeof value === 'function' ? (value as (...parts: unknown[]) => unknown).bind(inner) : value;
      }
      return (target as unknown as Record<PropertyKey, unknown>)[key];
    },
    has(target, key) {
      return inner ? key in inner : key in target;
    },
  });
}
