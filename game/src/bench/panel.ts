/**
 * The bench's panel, for Luc: a plain box in the top right, shown and hidden by the panel key. Every control calls
 * the same verbs as `window.__bench`. The mark key (or the Mark button) asks for one line and keeps the moment.
 * It is a tool, not part of the game's look: plain browser controls, its own small style, nothing of the theme.
 */
import type { Bench } from './bench.ts';

export interface PanelOptions {
  bench: Bench;
  mark(note: string): Promise<Record<string, unknown>>;
  panelKey: string;
  markKey: string;
  shown: boolean;
}

const STYLE = `
.bench-panel { position: fixed; top: 8px; right: 8px; z-index: 2147483000; width: 330px; max-height: calc(100vh - 16px); overflow: auto;
  font: 12px/1.35 -apple-system, system-ui, sans-serif; color: #111; background: #f4f4f4; border: 1px solid #888; border-radius: 4px;
  padding: 8px; box-shadow: 0 2px 10px rgba(0,0,0,.25); }
.bench-panel[hidden], .bench-mark[hidden] { display: none; }
.bench-panel h2 { font-size: 12px; margin: 0 0 6px; display: flex; justify-content: space-between; }
.bench-panel .row { display: flex; gap: 4px; margin: 4px 0; align-items: center; }
.bench-panel select, .bench-panel input { flex: 1; min-width: 0; font: inherit; padding: 2px; }
.bench-panel input[type=number] { flex: 0 0 52px; }
.bench-panel button { font: inherit; padding: 2px 8px; cursor: pointer; }
.bench-panel .out { margin-top: 6px; padding: 4px; background: #fff; border: 1px solid #ccc; white-space: pre-wrap; max-height: 130px; overflow: auto; }
.bench-mark { position: fixed; left: 50%; top: 30%; transform: translateX(-50%); z-index: 2147483001; width: min(520px, 92vw);
  font: 14px/1.4 -apple-system, system-ui, sans-serif; background: #fff; color: #111; border: 2px solid #c22; border-radius: 6px; padding: 12px; box-shadow: 0 4px 24px rgba(0,0,0,.4); }
.bench-mark input { width: 100%; box-sizing: border-box; font: inherit; padding: 6px; margin: 6px 0; }
.bench-mark .hint { font-size: 12px; color: #555; }
`;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string> = {}, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

function select(values: readonly { value: string; label: string }[]): HTMLSelectElement {
  const node = element('select');
  for (const entry of values) node.append(element('option', { value: entry.value }, entry.label));
  return node;
}

export function createPanel(options: PanelOptions): { toggle(): void; askMark(): void } {
  const { bench } = options;
  const listed = bench.list();
  document.head.append(element('style', {}, STYLE));

  const panel = element('div', { class: 'bench-panel', 'data-bench': 'panel' });
  panel.hidden = !options.shown;
  const out = element('div', { class: 'out' }, 'Ready. Pick a thing and press its button.');
  const show = (value: unknown): void => {
    out.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 1).slice(0, 1200);
  };
  const run = async (verb: string, ...args: unknown[]): Promise<void> => {
    out.textContent = `${verb}…`;
    try {
      const result = await bench.call(verb, args) as Record<string, unknown>;
      const summary = (bench.state() as { summary?: string }).summary ?? '';
      show(`${verb}: ${result && result.ok === false ? 'did not get there' : 'done'}\n${summary}`);
    } catch (error) {
      show(`${verb} failed: ${(error as Error).message}`);
    }
  };
  const row = (...nodes: HTMLElement[]): HTMLElement => {
    const node = element('div', { class: 'row' });
    node.append(...nodes);
    return node;
  };
  const button = (label: string, action: () => void): HTMLButtonElement => {
    const node = element('button', { type: 'button' }, label);
    node.addEventListener('click', action);
    return node;
  };

  const heading = element('h2');
  heading.append(element('span', {}, 'Bench'), element('span', {}, `${options.panelKey === 'Backquote' ? '`' : options.panelKey} hides · ${options.markKey === 'Backslash' ? '\\' : options.markKey} marks`));

  const place = select([
    ...listed.places.map((entry) => ({ value: entry.id, label: entry.name })),
    ...listed.regions.map((entry) => ({ value: `lake:${entry.id}`, label: `Open water: ${entry.name}` })),
    ...listed.survivors.map((entry) => ({ value: entry.id, label: `Beside ${entry.name}` })),
    { value: 'forest', label: 'In the bush by a trail' },
  ]);
  const hour = element('input', { type: 'number', min: '0', max: '24', step: '0.5', value: '12' });
  const weather = select(listed.weathers.map((kind) => ({ value: kind, label: kind })));
  const item = select(listed.items.map((entry) => ({ value: entry.id, label: entry.name })));
  const count = element('input', { type: 'number', min: '1', max: '99', value: '1' });
  const quest = select(listed.quests.map((entry) => ({ value: entry.id, label: `${entry.kind === 'main' ? entry.order : 'side'}: ${entry.name}` })));
  const step = element('select');
  const fillSteps = (): void => {
    step.replaceChildren(...(listed.quests.find((entry) => entry.id === quest.value)?.steps ?? []).map((entry) => element('option', { value: String(entry.step) }, `${entry.step}: ${entry.text}`.slice(0, 60))));
  };
  quest.addEventListener('change', fillSteps);
  fillSteps();
  const screen = select(listed.screens.map((id) => ({ value: id, label: id })));
  const animal = select(listed.animals.map((kind) => ({ value: kind, label: kind })));
  const scene = select(listed.scenes.map((name) => ({ value: name, label: name })));
  const camera = select(['play', 'orbit', 'top'].map((mode) => ({ value: mode, label: `camera: ${mode}` })));

  panel.append(
    heading,
    row(place, button('Go', () => void run('goto', place.value))),
    row(element('span', {}, 'Hour'), hour, button('Set', () => void run('time', Number(hour.value))), weather, button('Set', () => void run('weather', weather.value))),
    row(item, count, button('Give', () => void run('give', item.value, Number(count.value)))),
    row(button('Give all', () => void run('giveAll')), button('Clear pack', () => void run('clearPack'))),
    row(quest),
    row(step, button('Jump', () => void run('quest', quest.value, Number(step.value)))),
    row(screen, button('Open', () => void run('open', screen.value)), button('Close', () => void run('close'))),
    row(animal, button('See', () => void run('spawn', animal.value))),
    row(scene, button('Scene', () => void run('scene', scene.value))),
    row(camera, button('Set', () => void run('camera', camera.value === 'orbit' ? { mode: 'orbit', pitch: 0.5, distance: 14 } : { mode: camera.value }))),
    row(button('Hold', () => void run('pause')), button('Run', () => void run('resume')), button('+10 s', () => void run('step', 10)),
      button('HUD', () => void run('hud', (bench.state() as { screen?: { hudShown?: boolean } }).screen?.hudShown ? 'off' : 'on'))),
    row(button('Mark this moment', () => askMark()), button('State', () => show(bench.state()))),
    out,
  );
  document.body.append(panel);

  // The mark box: one line, Enter keeps it, Esc lets it go.
  const markBox = element('div', { class: 'bench-mark', 'data-bench': 'mark' });
  markBox.hidden = true;
  const field = element('input', { type: 'text', placeholder: 'One line: what is wrong or good here', maxlength: '500' });
  const hint = element('div', { class: 'hint' }, 'Enter keeps the note, the moment and a picture. Esc cancels.');
  markBox.append(element('strong', {}, 'Mark this moment'), field, hint);
  document.body.append(markBox);

  const askMark = (): void => {
    markBox.hidden = false;
    field.value = '';
    hint.textContent = 'Enter keeps the note, the moment and a picture. Esc cancels.';
    field.focus();
  };
  field.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      markBox.hidden = true;
      field.blur();
    }
    if (event.key !== 'Enter') return;
    hint.textContent = 'Saving…';
    void options.mark(field.value).then((result) => {
      if (result.ok) {
        markBox.hidden = true;
        field.blur();
        show(`Mark ${String(result.number)} kept: scratch/revamp/bench/marks/${String(result.folder)}`);
      } else {
        hint.textContent = `Not kept: ${JSON.stringify(result)}`;
      }
    }, (error: Error) => {
      hint.textContent = `Not kept: ${error.message}`;
    });
  });

  const toggle = (): void => {
    panel.hidden = !panel.hidden;
  };
  // In the capture phase, before the game's own key handler: these two keys are the bench's, never the game's.
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.code !== options.panelKey && event.code !== options.markKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code === options.panelKey) toggle();
    else askMark();
  }, { capture: true });
  // Clicks on the panel stay off the world (no orbit drag behind it).
  panel.addEventListener('pointerdown', (event) => event.stopPropagation());
  return { toggle, askMark };
}
