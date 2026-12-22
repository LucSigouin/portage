/** Paint is a local try-on until Apply. The little painted stamps stay
 * useful even on a machine where a second graphics context is unavailable. */
import type { PanelModel } from '../client/contracts.ts';
import { CANOE_NAME_LENGTH } from '../data/canoe-name.ts';
import { FINISH_IDS } from '../data/finishes.ts';
import type { FinishId } from '../data/finishes.ts';
import type { AttachmentId } from '../data/types.ts';
import { control, h } from './dom.ts';
import type { ViewNode } from './dom.ts';

type Paint = NonNullable<Extract<PanelModel, {id: 'canoe_builder'}>['paint']>;
export type DrawFinishes = (tier: number, parts: readonly AttachmentId[]) => HTMLCanvasElement[] | null;

const marks = {
  pines: ['#ef683a', '#204443', '<path d="M5 36l7-10-4 2 8-13 7 13-4-2 6 10zm13 2 9-13-5 2 5-8-3 1 6-13 7 13-4-1 6 9-4-2 9 11z"/>'],
  loon: ['#ffc552', '#162c3b', '<path d="M2 21l9-3c1-9 13-8 12 1l-1 6q10 0 24 8-9 5-29 3c-4-2-6-7-5-12z"/><path d="M13 23l8-2m-7 5 7-2m4 5 10 2" stroke="#fff9dc" stroke-dasharray="5 1.2" stroke-width="1.8"/><circle cx="15" cy="17" r="1.9" fill="#ec532f"/>'],
  bell: ['#244976', '#ffbd36', '<path d="M10 32q5-4 5-10c0-14 18-14 18 0q0 6 5 10v2H10z"/><circle cx="24" cy="11" r="3.2"/><circle cx="24" cy="35" r="3.8"/><path d="M18 26l2-8m-9-6h5m-2-3v6m21 1h5m-2-3v6" stroke="#fff4b7" stroke-width="1.7" />'],
  pilot: ['#ffba27', '#20394b', '<path d="M24 6q4 0 4 11l16 5v5l-17-2-1 10 5 2v3H17v-3l5-2-1-10-17 2v-5l16-5Q20 6 24 6"/><path d="M11 20v6m26-6v6" stroke="#fff8d6" stroke-width="2.5"/><path d="M17 12h14" stroke="#8d3428" stroke-width="1.6"/>'],
};

export function stamp(id: FinishId): string {
  const [sun,ink,mark] = marks[id];
  return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="' + sun +
    '"/><g fill="' + ink + '">' + mark + '<path d="M4 38l40 1-25 1zm8 5 27-2-6 2z"/></g></svg>';
}

// A distant treeline behind the same hull across all four swatches.
const trees = Array.from({ length: 62 }, (_, i) => {
  const x = i * 11, y = Math.round(208 - 27 * Math.sin(i * .086 + 2.36) - 21 * Math.sin(i * 7.3) ** 2);
  return 'M' + x + ' 252l-13 -18 7 3-4-11 5 2L' + x + ' ' + y + 'l8 28-4-2 9 17-6-3 9 20z';
}).join('');
const bay = '<svg viewBox="0 0 664 360" preserveAspectRatio="none" aria-hidden="true">' +
  '<path fill="#88afb6" d="M0 144L24 140l29 6 37-9 73 6 38-9 24 3 59-21 21 7 10-3 65 17 16-5 18 6 90-30 42 7 13 9 52-6 78 31v150H0Z"/>' +
  '<path fill="#5e8786" d="M0 152Q193 121 312 201Q366 227 475 175T664 154V279H0Z"/>' +
  '<path fill="#225958" d="' + trees + 'M0 249h680v34H0z"/>' +
  '<path fill="#70abb0" d="M0 266Q270 264 664 267V370H0Z"/>' +
  '<path stroke="#fff6d5" fill="none" stroke-width="2.1" d="M0 269L151 268M130 282l-79 2m435-13 186-1M343 300l219-2m-557 19 136-4m-16 28 282 1m201-6 87-2"/>' +
  '<path fill="#1c5151" d="M0 293l80-4-27 5zm570-5 104 4-13 4zm-35 40 102-2-65 6z"/></svg>';

export function paintView(paint: Paint): ViewNode {
  return h('div.iw-body.iw-paint', { key: 'paint-page' },
    h('div.iw-swatches', { role: 'group', 'aria-label': 'Try a design' }, paint.choices.map(choice =>
      control(h('button.iw-swatch', {
        key: choice.id, type: 'button', 'data-finish': choice.id,
        'aria-pressed': String(paint.selected === choice.id),
      }, h('i', { html: stamp(choice.id), 'aria-hidden': 'true' }),
      h('span', null, choice.name, h('small', null, choice.worn ? 'On the canoe' : choice.locked ? 'Locked' : 'Available'))), choice.intent))),
    h('figure.iw-paint-view', null,
      paint.canName ? h('div.iw-inscription', { key: 'name-' + paint.canoeName },
        h('label', null, 'Canoe name',
          h('input', { type: 'text', 'data-canoe-name': 'true', maxlength: CANOE_NAME_LENGTH, autocomplete: 'off',
            placeholder: paint.canoeName || 'Name your canoe' })),
        h('button.iw-btn', { type: 'button', 'data-name-boat': 'true' }, 'Set name'),
        paint.canoeName ? control(h('button.iw-btn', { type: 'button' }, 'Clear'), { type: 'name_canoe', name: '' }) : null)
        : h('em.iw-inscription', null, paint.canoeName || 'The host can name the canoe on shore.'),
      h('div.iw-painted-bay', null,
        h('i.iw-paint-sky', { html: bay, 'aria-hidden': 'true' }),
        h('div.iw-boat-picture', { role: 'img', 'aria-label': paint.name + '. ' + paint.legend + ' ' + paint.fitted }),
        h('i.iw-paint-stamp', { html: stamp(paint.selected), 'aria-hidden': 'true' })),
      h('figcaption', null, h('em', null, paint.legend), h('small', null, paint.fitted))));
}

export class PaintPictures {
  private readonly draw?: DrawFinishes;
  private key = '';
  private timer: number | null = null;
  private kept: HTMLCanvasElement[] | null = null;

  constructor(draw?: DrawFinishes) {
    this.draw = draw;
  }

  sync(root: HTMLElement, paint: Paint | null): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    if (!paint || !this.draw) return;
    const slot = root.querySelector<HTMLElement>('.iw-boat-picture');
    if (!slot) return;
    const { tier, parts, selected } = paint;
    const key = tier + '/' + parts.join();
    const place = () => {
      const canvas = this.kept?.[FINISH_IDS.indexOf(selected)];
      if (canvas) slot.replaceChildren(canvas);
    };
    if (key === this.key) return place();
    slot.replaceChildren();
    this.timer = window.setTimeout(() => {
      this.timer = null;
      if (!slot.isConnected) return;
      this.key = key;
      this.kept = this.draw!(tier, parts);
      place();
    }, 0);
  }

  dispose(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.kept = null;
    this.key = '';
  }
}
