import type { FieldWork, WorkAction } from '../client/fieldwork.ts';
import type { InterfaceIntent } from '../client/intents.ts';
import { h, control } from './dom.ts';
import { INSTRUMENTS } from './instruments.ts';
import './fieldwork.css';

function readout(w: FieldWork) {
  const { kind, value, target, ready } = w;
  switch (kind) {
    case 'patch':
      return {
        tip: 'Cover the two leaking seams with three sheets of bark. Press each one into the pitch.',
        status: ready ? 'Both seams sealed. Ready for the water.' : `${value} of 3 patches set`,
        act: 'Press bark',
        confirm: 'Finish repair',
        style: [0, 1, 2].map((i) => `--strip${i}:${i < value ? 1 : 0}`).join(';'),
      };
    case 'radio': {
      const strength = ready ? 100 : Math.max(2, 100 - 2 * Math.abs(target - value));
      return {
        tip: 'Move the needle until you pick up Tom’s three clicks.',
        status: ready ? 'Click, click, click. That’s Tom.' : `Dial ${value}   ·   Signal ${strength}%`,
        act: '',
        confirm: 'Tune & fit radio',
        style: `--needle:${value * 1.64}px;--dial:${value * 2.8 - 140}deg;--signal:${strength / 100};--lamp:${ready ? '#ffd57d' : '#74573b'}`,
      };
    }
    case 'sight':
      return {
        tip: 'Turn the brass sight until the notch frames the red mark in the northwest.',
        status: ready ? `The cairn lines up at ${target}°.` : `Bearing   ${String(value).padStart(3, '0')}°`,
        act: '',
        confirm: 'Mark bearing',
        style: `--target:${target}deg;--angle:${value}deg`,
      };
    case 'winch':
      return {
        tip: 'Turn the winch to bring the load alongside. The ratchet holds between pulls.',
        status: ready
          ? 'The load is clear of the water.'
          : `${target - value} ${target - value === 1 ? 'turn' : 'turns'} to the surface`,
        act: 'Turn winch',
        confirm: 'Take cargo',
        style: `--angle:${value * 120}deg;--rise:${-14 * value}px;--cable:${1 - value / 6}`,
      };
  }
}

export function workView(w: FieldWork, still: boolean) {
  const v = readout(w);
  const button = (move: Exclude<WorkAction['move'], 'set'>, label: string, disabled = false, style = '') =>
    control(h('button.iw-btn', { key: move, class: style, type: 'button', disabled }, label), { type: 'work', move });
  const patch = w.kind === 'patch';
  const dial = !v.act;
  return [
    h(
      'section.iw-work.iw-paper',
      {
        key: w.kind,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': w.name,
        'data-job': w.kind,
        'data-ready': String(w.ready),
        'data-still': still,
        style: v.style,
      },
      h('i.iw-tape'),
      h('h2', null, w.name),
      h('p.iw-work-tip', null, v.tip),
      h(
        'div.iw-work-figure',
        null,
        h('div.iw-work-art', { html: INSTRUMENTS[w.kind], 'aria-hidden': 'true', 'data-dial': dial ? w.kind : null }),
        !dial && !w.ready
          ? control(
              h('button.iw-work-spot', {
                key: 'spot',
                type: 'button',
                'aria-label': patch ? 'Set patch ' + (w.value + 1) : 'Pull the crank',
                tabindex: -1,
                style: patch ? `left:${[145, 215, 312][w.value] / 4.6}%;top:${w.value === 1 ? 56 : 52}%` : null,
              }),
              { type: 'work', move: 'next' },
            )
          : null,
      ),
      h('p.iw-work-readout', { role: 'status' }, v.status),
      h(
        'div.iw-work-actions',
        null,
        button('cancel', 'Back', false, 'iw-quiet'),
        dial
          ? [
              button('back', w.kind === 'sight' ? '↶ Left' : '− Lower'),
              button('next', w.kind === 'sight' ? 'Right ↷' : 'Higher +'),
            ]
          : button('next', v.act, w.ready, w.ready ? '' : 'iw-go'),
        button('apply', v.confirm, !w.ready, w.ready ? 'iw-go' : ''),
      ),
      h(
        'small.iw-work-keys',
        null,
        dial
          ? w.kind === 'radio'
            ? 'Drag the needle or use ← →'
            : 'Turn the sight or use ← →'
          : 'Space to ' + v.act.toLowerCase(),
        '   ·   Enter to finish   ·   Esc to go back',
      ),
    ),
  ];
}

/** Pointer capture keeps the dial turning if the finger leaves the print. */
export function wireInstrument(layer: HTMLElement, emit: (intent: InterfaceIntent) => void, signal: AbortSignal) {
  let knob = false;
  const turn = (e: PointerEvent) => {
    const art = layer.querySelector<HTMLElement>('[data-dial]');
    if (!art) return;
    const box = art.getBoundingClientRect();
    const x = ((e.clientX - box.left) * 460) / box.width;
    const y = ((e.clientY - box.top) * 196) / box.height;
    const compass = art.dataset.dial === 'sight';
    if (e.type === 'pointerdown') knob = !compass && Math.hypot(x - 357, y - 137) <= 32;
    let value = (x - 210) / 1.64;
    if (compass || knob) {
      const dx = x - (compass ? 230 : 357),
        dy = (compass ? 96 : 137) - y;
      if (Math.hypot(dx, dy) < 6) return;
      const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
      value = compass ? angle : (angle + 140) / 2.8;
    }
    emit({ type: 'work', move: 'set', value });
  };
  layer.addEventListener(
    'pointerdown',
    (e) => {
      if (!(e.target instanceof Element) || !e.target.closest('[data-dial]') || e.button !== 0) return;
      layer.setPointerCapture(e.pointerId);
      turn(e);
    },
    { signal },
  );
  layer.addEventListener(
    'pointermove',
    (e) => {
      if (layer.hasPointerCapture(e.pointerId)) turn(e);
    },
    { signal },
  );
}
