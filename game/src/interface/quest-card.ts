import type { HudModel, QuestTrackerModel } from '../client/contracts.ts';
import { QUEST_FOLD, QUEST_OVERLAP } from '../client/viewmodels/quest-change.ts';
import type { QuestChange } from '../client/viewmodels/quest-change.ts';
import { h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { illustrations } from './illustrations.ts';
import { keyFace, keyedText } from './keycaps.ts';
import { pinCardsView } from './pins.ts';
import { brush, check, landscape, questSeal } from './quest-ink.ts';
import './quest-card.css';

const sideArt: Partial<Record<QuestTrackerModel['questId'], string>> = {
  full_rack: illustrations.smoked_fish, ten_bottles: illustrations.message_bottle,
  odile_windfall: illustrations.apple, odile_something_sweet: illustrations.jam,
  odile_garden_afloat: illustrations.planter, wren_bell_rope: illustrations.rope,
  tink_hot_work: illustrations.charcoal, tink_heavy_lifting: illustrations.winch,
  every_last_one: illustrations.plank_chest, dads_spot_1: illustrations.dads_spoon,
  dads_spot_2: illustrations.berry_pail, dads_spot_3: illustrations.chain_link,
  dads_spot_4: illustrations.pilot_compass, dads_spot_5: illustrations.dads_tin,
};

const drawing = (name: string, html: string): ViewNode => h('i.' + name, { html, 'aria-hidden': 'true' });

/** A single collection shows its item tally. A journey counts steps, with any item tally beside its step. */
function entry(quest: QuestTrackerModel, first: boolean, multiple: boolean): ViewNode {
  const steps = quest.objectives;
  const finished = steps.filter(step => step.done);
  const count = steps.length === 1 && steps[0].progressText || `${finished.length}/${steps.length}`;
  const next = steps.find(step => !step.done);
  const last = finished.at(-1);
  const art = sideArt[quest.questId] ?? illustrations.signal_flag;
  return h('div.iw-tracker.iw-mission', { key: quest.questId, class: first ? 'iw-lead' : '', 'data-quest': quest.questId },
    drawing('iw-mission-art', art),
    h('div.iw-mission-lines', null,
      h('h3', null, h('em', null, quest.name),
        quest.ready ? h('span.iw-turn-in', null, 'Ready') : h('b', { title: count }, count.replaceAll(' ', ''))),
      steps.map((step, index) => {
        if (!first && step.done) return null;
        // Keep the latest checked step and the next action together. The log carries the complete list.
        const shown = step === next || (first && step === last);
        return h('div.iw-mission-step', { key: index, hidden: !shown, class: step.done ? 'iw-done' : '' },
          step.done ? drawing('iw-checked', check) : null,
          h(step.done ? 's' : 'span', null, step.text),
          step.progressText && (steps.length > 1 || quest.ready) ? h('b', null, ' ', step.progressText) : null);
      }),
      quest.tip ? h('p.iw-step-tip', { hidden: multiple && !quest.ready }, keyedText(quest.tip)) : null));
}

function ease(time: number, start: number, duration: number): number {
  const t = Math.max(0, Math.min(1, (time - start) / duration));
  return t * t * (3 - 2 * t);
}

/** A fractional grid row fits the actual handwriting at every type size. */
function fold(key: string, open: number, style: string, ...contents: ViewNode[]): ViewNode {
  return h('div.iw-quest-fold', { key, style: `grid-template-rows:${open}fr;${style}`, 'aria-hidden': open === 0 ? 'true' : null },
    h('div.iw-quest-layer', null, contents));
}

function completion(change: QuestChange, multiple: boolean): ViewNode {
  const { previous, index, name } = change.completed!;
  const t = change.seconds;
  const press = ease(t, .055, .16);
  const out = ease(t, QUEST_FOLD, QUEST_OVERLAP);
  const style = `--previous:${1 - ease(t, 0, .1)};--press:${press};--tick:${ease(t, .13, .26)};--strike:${ease(t, .32, .36)};
    --rays:${change.still ? 0 : ease(t, .16, .12) - ease(t, .36, .28)};--lift:${out}`;
  return fold('done-' + name, 1 - out, style,
    h('div.iw-previous', { 'aria-hidden': 'true' }, previous ? entry(previous, index === 0, multiple) : null),
    h('div.iw-quest-finished', { role: 'status' },
      drawing('iw-quest-seal', questSeal),
      h('div', null, h('small', null, 'Quest complete'), h('em', null, name))));
}

function arriving(row: ViewNode, change: QuestChange): ViewNode {
  const t = change.reveal;
  const open = ease(t, 0, QUEST_OVERLAP);
  const style = `--flag:${ease(t, 0, .24)};--name:${ease(t, .04, .3)};--step:${ease(t, .24, .28)};
    --tip:${ease(t, .4, .3)};--wash:${ease(t, .17, .42)};--dry:${1 - ease(t, 1.02, .45)}`;
  return fold('new-' + row.key, open, style, h('div.iw-quest-new', null, row));
}

export function notesView(hud: HudModel): ViewNode[] {
  const { trackers, pins, questChange: change } = hud;
  const objectives = trackers.reduce((n, t) => n + t.objectives.length, 0);
  const supplies = pins.reduce((n, p) => n + p.lines.length + p.notes.length, 0);
  const compact = hud.crew.length >= 3 || (hud.crew.length > 1 && objectives > 4)
    || objectives > 8 || (pins.length > 0 && trackers.length > 1);
  const foldPins = compact || supplies + objectives > 13 || (pins.length > 1 && objectives > 4);
  const key = trackers[0]?.logKey || change?.completed?.previous?.logKey;
  const entries = trackers.map((tracker, index) => {
    const row = entry(tracker, index === 0, trackers.length > 1);
    return change?.arriving.includes(index) ? arriving(row, change) : row;
  });
  if (change?.completed) entries.splice(change.completed.index, 0, completion(change, trackers.length > 1));
  const ink = change?.arriving.length ? ease(change.reveal, 0, .24) - ease(change.reveal, 1.26, .28) : 0;
  const label = ink < .5 ? 'Tracked quests' : change?.arriving.length === 1 ? 'New quest' : 'New quests';
  return [h('div.iw-notes.iw-paper.iw-field', { key: 'notes', class: compact ? 'iw-compact' : '' },
    h('i.iw-tape'),
    h('div.iw-field-sky', { class: hud.night ? 'iw-night' : '' },
      drawing('iw-field-scene', landscape),
      h('span', { 'aria-label': hud.clockText }, hud.clockText.replace(', ', ' · ')),
      h('em', null, hud.placeText),
      h('div.iw-weather', { class: hud.stormWarning ? 'iw-tone-danger' : '' }, hud.weatherText)),
    entries.length ? h('div.iw-quest-band', null, drawing('iw-quest-brush', brush),
      ink > 0 ? h('i.iw-quest-brush.iw-fresh', { 'aria-hidden': 'true', html: brush, style: `clip-path:inset(0 ${(1 - ink) * 100}% 0 0)` }) : null,
      h('span', { style: ink > 0 ? `opacity:${Math.abs(2 * ink - 1)}` : null }, label),
      key ? h('kbd', null, keyFace(key)) : null) : null,
    h('div.iw-field-entries', null,
      entries,
      pinCardsView(pins, trackers.length, foldPins)))];
}
