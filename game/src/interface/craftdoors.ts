/**
 * The crafting panel's row of cards, in the Ink & Wash hand (Luc, Round 4).
 *
 * C lists hand crafts only. In a camp, a row of cards stands across the top of the panel: the hands, then one card
 * for each station of that camp (the campfire, the stump bench, Tink's hearth and forge). A click on a card shows
 * that station's own menu. Switching is a plain swap, as in the boat's menu: no slide and no fade.
 *
 * Pure, like `views.ts`: every word and every intent comes from the model.
 */
import './craftdoors.css';
import type { CraftDoorKind, CraftDoorModel } from '../client/viewmodels/handcraft.ts';
import { control, h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { STATION_KIND_ICON } from './stationicons.ts';
import { illustrations } from './illustrations.ts';

/** A fire on the ground and a firebox have separate silhouettes. */
export const CRAFT_DOOR_ICON: Record<CraftDoorKind, string> = {
  hands: STATION_KIND_ICON.hands,
  campfire: STATION_KIND_ICON.fire,
  hearth: illustrations.firebox,
  bench: STATION_KIND_ICON.bench,
  smoker: STATION_KIND_ICON.smoker,
  forge: STATION_KIND_ICON.forge,
};

/** The line under the cards that says what their red ! means. */
export const CRAFT_DOORS_KEY = 'on a card: a quest wants something made there.';

/** The red ! on a card: the same mark the recipes carry, named by the quest. */
const questMark = (questText: string): ViewNode | null => (questText
  ? h('b.iw-quest-mark', { key: 'quest', title: questText, 'aria-label': questText }, '!')
  : null);

/**
 * The row of cards, or nothing away from a camp. The card of the menu that is open is ruled in ink and underlined.
 * `data-craft-tab` names each.
 */
export function craftDoorsView(doors: CraftDoorModel[]): ViewNode | null {
  if (doors.length === 0) return null;
  return h('nav.iw-craft-doors', { key: 'craft-doors', 'aria-label': 'What to craft with' },
    doors.map((door) => control(h('button.iw-craft-door', {
      key: door.tab, type: 'button', class: door.selected ? 'iw-on' : '', 'data-craft-tab': door.tab,
      'aria-current': door.selected ? 'page' : null, title: `${door.label}. ${door.about}`,
    },
    h('i.iw-i.iw-craft-ico', { html: CRAFT_DOOR_ICON[door.kind], 'aria-hidden': 'true' }),
    h('span.iw-label', null, door.label),
    questMark(door.questText)), door.intent)),
  // What the red ! means, while a card carries one (the master review of round 4, finding 6). It stands still.
  doors.some((door) => door.questText) ? h('small.iw-craft-doors-key', { key: 'quest-key' },
    h('b.iw-craft-key-mark', { 'aria-hidden': 'true' }, '!'), CRAFT_DOORS_KEY) : null);
}

/** The quiet line under the hand crafts: where the rest is made. */
export const craftRestView = (text: string): ViewNode | null => (text ? h('p.iw-craft-rest', { key: 'rest' }, text) : null);
