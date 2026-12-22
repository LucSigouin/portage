/** Toasts: what just happened, in a line. Built from the rules engine's events. */
import {
  ATTACHMENTS, HULL_TIERS, ISLANDS_BY_ID, NODES_BY_ID, QUESTS, RECIPES, REGIONS_BY_ID, WEATHER,
} from '../../data/index.ts';
import type { ItemId } from '../../data/index.ts';
import { CAMP_NAMES } from '../../data/camp.ts';
import { FINISHES } from '../../data/finishes.ts';
import type { GameEvent, GameState, PlayerId } from '../../sim/index.ts';
import { playerOf, questWords, selectTimeOfDay } from '../../sim/index.ts';
import { jarMilestone, perkText } from '../../sim/perks.ts';
import { questCompleteText } from './questwords.ts';
import { countedName, itemName, needsText } from './format.ts';
import { jarFoundByOtherText } from './notebook.ts';
import { crewName } from './hud.ts';
import { takeBackAction } from './takeback.ts';
import { voteEndedText } from './vote.ts';
import type { ToastModel, Tone } from './types.ts';

export interface ToastInput {
  /** A newer status from the same operation replaces the previous one. */
  group?: 'camp' | 'connection' | `seat:${PlayerId}`;
  text: string;
  tone: Tone;
  /** The item a loot toast is about, for its icon. */
  itemId?: ItemId;
  /** Ordinary supplies only. A returned drop, gift or craft has its own receipt. */
  pickup?: { count: number; stowed: number };
  /** The note of a drop made by hand: it offers to take that drop back, by its number (`takeback.ts`). */
  takeBack?: number;
  /** The drops this note says are back: their own notes go. */
  undoes?: number[];
  /** Words in it a player typed (crewmates' names): the view never draws a key box in them (`keyedText`). */
  said?: string[];
}

const toast = (text: string, tone: Tone = 'info', itemId?: ItemId): ToastInput => (itemId ? { text, tone, itemId } : { text, tone });
function destination(count: number, stowed: number): string {
  if (!stowed) return '';
  return stowed === count ? ' · In canoe' : ` · ${stowed} in canoe`;
}

function pickupToast(itemId: ItemId, count: number, stowed: number): ToastInput {
  return {
    text: `+${count} ${itemName(itemId)}${destination(count, stowed)}`,
    tone: 'info', itemId, pickup: { count, stowed },
  };
}

/** A note that names crewmates, by the names they typed. */
const naming = (input: ToastInput, ...names: (string | null)[]): ToastInput => {
  const said = names.filter((name): name is string => name !== null && name !== 'You');
  return said.length > 0 ? { ...input, said } : input;
};

/**
 * True for an event whose note belongs to the whole crew, whoever caused it. Tools and key items
 * are the crew's the moment one player has them, so the news is everyone's.
 */
export function isCrewNote(event: GameEvent): boolean {
  // A jar from Tom is the crew's news too: the finder reads it on its card, the rest of the crew in a note.
  if (event.type === 'bottle_found' || event.type === 'pilot_read') return true;
  return event.type === 'item_gained' && (event.container === 'belt' || event.container === 'key_items');
}

/**
 * Who a crew note is about, as the reader sees it: "You", or the finder's label. Null when playing
 * alone (there is nobody else to tell apart) and when the event names no player.
 */
function finderName(event: GameEvent, state: GameState, readerId: PlayerId): string | null {
  if (state.players.length < 2 || event.playerId === undefined) return null;
  return event.playerId === readerId ? 'You' : crewName(state, event.playerId);
}

/**
 * One event as a toast, or null when it needs no words (the HUD already shows it).
 * `readerId` is the player reading it. `made` is true for a tool that came off a bench this frame.
 */
export function toastForEvent(event: GameEvent, state: GameState, readerId: PlayerId = 0, made = false): ToastInput | null {
  switch (event.type) {
    case 'item_gained': {
      const finder = isCrewNote(event) ? finderName(event, state, readerId) : null;
      if (event.container === 'belt') {
        return naming(toast(finder
          ? `${finder} ${made ? 'made' : 'found'} a new tool: ${itemName(event.itemId)}`
          : `New tool: ${itemName(event.itemId)}`, 'good', event.itemId), finder);
      }
      if (event.container === 'key_items') {
        return naming(toast(`${finder ? `${finder} found` : 'Found'}: ${itemName(event.itemId)}`, 'good', event.itemId), finder);
      }
      // Handed over by a crewmate (`sim/give.ts`): the note says who.
      if (event.givenBy !== undefined) {
        const giver = crewName(state, event.givenBy);
        return naming(toast(`${giver} gave you ${countedName(event.itemId, event.count)}`, 'good', event.itemId), giver);
      }
      const stowed = event.container === 'cargo' && playerOf(state, readerId).mode === 'foot' ? event.count : 0;
      return pickupToast(event.itemId, event.count, stowed);
    }
    case 'item_lost': {
      // Given to a crewmate: nothing was lost, and there is nothing to take back.
      if (event.givenTo !== undefined) {
        const taker = crewName(state, event.givenTo);
        return naming(toast(`You gave ${taker} ${countedName(event.itemId, event.count)}`, 'info', event.itemId), taker);
      }
      const lost = toast(`-${event.count} ${itemName(event.itemId)}`, 'warning', event.itemId);
      return event.dropId === undefined ? lost : { ...lost, takeBack: event.dropId };
    }
    case 'item_left_behind':
      return toast(`No room: ${countedName(event.itemId, event.count)} left at the ${NODES_BY_ID[event.nodeId].name.toLowerCase()}`, 'warning', event.itemId);
    case 'crafted': {
      const output = RECIPES[event.recipeId].output;
      return toast(`Made ${countedName(output.itemId, (event.produced ?? output.count * event.count))}`, 'good', output.itemId);
    }
    case 'harvest_blocked':
      return toast(`${NODES_BY_ID[event.nodeId].name}: ${needsText(event.missing).toLowerCase()}`, 'warning');
    case 'pilot_read': {
      const finder = finderName(event, state, readerId);
      if (finder === null || finder === 'You') return null;
      const line = event.page === 'pilot_log' ? 'filed the ranger’s log in your notebook.'
        : 'found the pilot’s map. Pilot paint unlocked for the crew.';
      return naming(toast(`${finder} ${line}`, 'good'), finder);
    }
    case 'bottle_found': {
      // The finder reads the whole jar on its card (`notebook.ts`, opened by the session): no note for them.
      const finder = finderName(event, state, readerId);
      if (finder === null || finder === 'You') return null;
      return naming(toast(jarFoundByOtherText(finder, event.bottleId, state.bottlesFound.length), 'good'), finder);
    }
    case 'cache_hauled':
      return toast('Hauled up a sunk load', 'good');
    case 'quest_started':
      return toast(`New quest: ${QUESTS[event.questId].name}`, 'good');
    case 'quest_advanced':
      if (event.tinkSignal) return toast('Tink’s set · • • •   /   • • • · From the north', 'good');
      if (event.questId === 'ten_bottles' && event.progress < event.required) {
        const perk = jarMilestone(event.progress);
        return perk ? toast(perk, 'good') : null;
      }
      return event.progress >= event.required
        ? toast(`Done: ${questWords(state, event.questId).objectives[event.objectiveIndex] ?? QUESTS[event.questId].objectives[event.objectiveIndex].text}`, 'good')
        : null;
    case 'quest_ready':
      return toast(`Ready to hand in: ${QUESTS[event.questId].name}`, 'good');
    case 'quest_completed': {
      const perk = perkText(event.questId);
      return toast([questCompleteText(event.questId), perk].filter(Boolean).join(' · '), 'good');
    }
    case 'hull_upgraded':
      return toast(`Hull rebuilt: ${HULL_TIERS[event.tier].name}`, 'good');
    case 'camp_changed': {
      const names = CAMP_NAMES;
      if (event.action === 'build') return { ...toast(`${names[event.stations[0]]} built`, 'good'), group: 'camp' };
      const list = event.stations.map((id) => names[id].toLowerCase()).join(', ');
      return { ...toast(`${event.action === 'pack' ? 'Packed' : 'Set up'} ${list}`, 'good'), group: 'camp' };
    }
    case 'finish_earned':
      if (event.finish === 'pilot') return null; // The card or the finder's message already tells the crew.
      return toast(`${FINISHES[event.finish].name} paint unlocked for the crew. Find it in Canoe builder.`, 'good');
    case 'canoe_painted':
      return toast(`The crew’s canoe wears ${FINISHES[event.finish].name}.`, 'good');
    case 'attachment_built':
      return toast(`Built: ${ATTACHMENTS[event.attachmentId].name}`, 'good');
    case 'weather_changed':
      return toast(`Weather: ${WEATHER[event.kind].name.toLowerCase()}`, event.kind === 'storm' ? 'danger' : 'info');
    case 'storm_warning':
      return toast(`Storm in ${Math.round(event.secondsUntilStorm)} s. Get ashore.`, 'danger');
    case 'rough_water':
      return toast(`Rough water (${event.roughness.toFixed(1)}) against stability ${event.stability}. She is taking on water.`, 'danger');
    case 'swamping_warning':
      return toast('Nearly swamped. Bail, or land.', 'danger');
    case 'capsized':
      return toast('Capsized.', 'danger');
    case 'exhausted':
      return toast('You collapse, exhausted.', 'danger');
    case 'washed_ashore': {
      const lost = event.lost.map((stack) => countedName(stack.itemId, stack.count)).join(', ');
      // A place's landing has its name. A portage's end, or a beach between places, has none: it is the shore.
      const where = event.islandId !== null ? `Washed ashore on ${ISLANDS_BY_ID[event.islandId].name}.` : 'Washed up on the shore.';
      return toast(`${where}${lost ? ` Lost: ${lost}.` : ' Nothing lost.'}`, 'danger');
    }
    case 'landed':
      return event.islandId ? toast(`Ashore on ${ISLANDS_BY_ID[event.islandId].name}`) : null;
    case 'slept':
      return toast(`Slept ${Math.round(event.hours)} h. Day ${selectTimeOfDay(state).day}.`);
    case 'region_entered':
      return toast(`Entering ${REGIONS_BY_ID[event.regionId].name}`);
    case 'island_discovered':
      return toast(`Charted: ${ISLANDS_BY_ID[event.islandId].name}`, 'good');
    case 'fog_turned_back':
      return toast('The fog turns you around. It takes a lantern mast and a radio to cross.', 'warning');
    case 'meter_low':
      return toast({ hunger: 'Hungry.', thirst: 'Thirsty.', energy: 'Worn out.' }[event.meter], 'warning');
    case 'lantern_toggled':
      return toast(event.lit ? 'Lantern lit' : 'Lantern out');
    case 'sail_changed':
      return toast(event.raised ? 'Sail raised' : 'Sail lowered');
    case 'line_trailed':
      return toast(event.out ? 'Line out. Keep an easy pace for a bite.' : 'Line in');
    case 'paddle_found':
      return toast('Tom’s old paddle. Power strokes cost the crew 25% less energy.');
    case 'rain_collected':
      return toast('The rain catcher filled a jar');
    case 'fish_caught':
      return toast('The fishing rig landed a fish');
    case 'planter_harvested':
      return toast('The planter is ready: berries and roots');
    case 'rewards_pending':
      return toast('No room for the reward. Claim it from the inventory.', 'warning');
    case 'game_completed':
      return toast('Signal fire lit. Watch the sky.', 'good');
    // Tom's words are on the screen already.
    case 'tom_met':
      return null;
    case 'plane_passed':
      return toast('The plane rocked its wings. They saw the fire.', 'good');
    case 'spot_marked':
      // Your own mark is on your map already: the note is for the rest of the crew.
      if (event.who === readerId) return null;
      const marker = crewName(state, event.who);
      return naming(toast(`${marker} marked a spot on the map`), marker);
    case 'vote_ended': {
      // The crew's vote on a canoe build ended without the piece (`vote.ts`): everyone reads why.
      const ended = voteEndedText(event, state, readerId);
      return naming(toast(ended.text, 'warning'), ended.name);
    }
    case 'crew_changed': {
      // Your own coming and going is no news to you.
      if (event.who === readerId) return null;
      const name = crewName(state, event.who);
      const text = { joined: `${name} joined the crew`, away: `${name} is away`, back: `${name} is back` }[event.change];
      return naming({ ...toast(text), group: `seat:${event.who}` }, name);
    }
    // The portage (`sim/portage.ts`): a crewmate's lift, hold, let-go or set-down is news; your own is on your prompt.
    case 'portage_lifted':
    case 'portage_held':
    case 'portage_let_go':
    case 'portage_set_down': {
      if (event.playerId === undefined || event.playerId === readerId) return null;
      const name = crewName(state, event.playerId);
      const done = { portage_lifted: 'lifted the canoe', portage_held: 'took hold of the canoe', portage_let_go: 'let go of the canoe', portage_set_down: 'set the canoe down' }[event.type];
      return naming(toast(`${name} ${done}`), name);
    }
    // The HUD, the prompt, the dialogue panel or the arrival card (`arrival.ts`) already shows these.
    case 'place_reached':
    case 'bell_rung':
    case 'ate':
    case 'drank':
    case 'harvest_started':
    case 'node_depleted':
    case 'canoe_beached':
    case 'canoe_launched':
    case 'boarded':
    case 'dialogue_opened':
    case 'dialogue_closed':
    case 'spoken':
    case 'autosave_requested':
      return null;
  }
}

/**
 * A frame's events as toasts. Gains of the same item add up into one line,
 * and what a capsize took is told once, by the washed-ashore toast.
 * The reader's location matters when a full backpack sends supplies to the canoe.
 * `frame` is everything that happened this frame, when `events` is only the part one player hears.
 */
export function toastsFromEvents(
  events: readonly GameEvent[], state: GameState, readerId: PlayerId = 0, frame: readonly GameEvent[] = events,
): ToastInput[] {
  // A tool that a recipe turned out this frame was made, not found. The bench note is the maker's
  // own, so it is looked for in the whole frame, not in what this reader hears.
  const madeBy = new Set<string>();
  for (const event of frame) {
    if (event.type === 'crafted') madeBy.add(`${event.playerId}:${RECIPES[event.recipeId].output.itemId}`);
  }
  const washedAshore = events.some((event) => event.type === 'washed_ashore');
  const finishedLanding = events.some((event) => event.type === 'landed')
    && events.some((event) => event.type === 'quest_completed' && event.questId === 'bail_out');
  const gains = new Map<ItemId, { total: number; stowed: number }>();
  for (const event of events) {
    if (event.type === 'item_gained' && event.givenBy === undefined && (event.container === 'backpack' || event.container === 'cargo')) {
      const gain = gains.get(event.itemId) ?? { total: 0, stowed: 0 };
      gain.total += event.count;
      if (event.container === 'cargo') gain.stowed += event.count;
      gains.set(event.itemId, gain);
    }
  }
  const stowedOnFoot = (id: ItemId): number => playerOf(state, readerId).mode === 'foot' ? gains.get(id)?.stowed ?? 0 : 0;
  const toasts: ToastInput[] = [];
  const told = new Set<string>();
  for (const event of events) {
    if (event.type === 'item_lost' && washedAshore) continue;
    // The field notes and journal handle quests. Keep the caption for Tink's
    // radio clicks, and let item events report the actual rewards.
    if (event.type === 'quest_started' || event.type === 'quest_ready' || event.type === 'quest_completed'
      || (event.type === 'quest_advanced' && !event.tinkSignal)) continue;
    // A matching belt note already names the new tool (and its maker in a crew).
    if (event.type === 'crafted' && events.some(gain => gain.type === 'item_gained' && gain.container === 'belt'
      && gain.playerId === event.playerId && gain.itemId === RECIPES[event.recipeId].output.itemId)) continue;
    // The arrival card already names the beach.
    if (finishedLanding && event.type === 'landed') continue;
    if (event.type === 'item_gained' && event.givenBy === undefined && gains.has(event.itemId)) {
      if (told.has(event.itemId)) continue;
      told.add(event.itemId);
      const { total } = gains.get(event.itemId)!;
      // A drop taken back: the note that offered it goes as this one comes.
      const undoes = events.flatMap((other) => (other.type === 'item_gained' && other.itemId === event.itemId && other.dropId !== undefined ? [other.dropId] : []));
      // If the whole stack came from crafting, a single "Made" note covers it.
      if (!undoes.length && events.some(other => {
        if (other.type !== 'crafted' || other.playerId !== event.playerId) return false;
        const output = RECIPES[other.recipeId].output;
        return output.itemId === event.itemId && (other.produced ?? output.count * other.count) === total;
      })) continue;
      const gained = pickupToast(event.itemId, total, stowedOnFoot(event.itemId));
      toasts.push(undoes.length > 0 ? { ...gained, pickup: undefined, undoes } : gained);
      continue;
    }
    const made = event.type === 'item_gained' && madeBy.has(`${event.playerId}:${event.itemId}`);
    const built = toastForEvent(event, state, readerId, made);
    if (built && event.type === 'crafted') {
      const output = RECIPES[event.recipeId].output;
      const count = event.produced ?? output.count * event.count;
      if (gains.get(output.itemId)?.total === count) built.text += destination(count, stowedOnFoot(output.itemId));
    }
    if (built) toasts.push(built);
  }
  return toasts;
}

/**
 * The notes one player reads this frame: their own, the ones nobody in particular caused, and
 * the crew's (a new tool, a key item), whoever found it.
 */
export function toastsForPlayer(events: readonly GameEvent[], state: GameState, playerId: PlayerId): ToastInput[] {
  const heard = events.filter((event) => event.playerId === undefined || event.playerId === playerId || isCrewNote(event));
  return toastsFromEvents(heard, state, playerId, events);
}

export const TOAST_SECONDS: Readonly<Record<Tone, number>> = { info: 3.5, good: 5, warning: 5, danger: 7 };
export const MAXIMUM_TOASTS = 6;
const PICKUP_SECONDS = 5;
const HANDFUL_SECONDS = 1.65;

/** The toasts on screen. Runs on real time, so they fade while the game is paused too. */
export class ToastQueue {
  private entries: {
    id: number; text: string; tone: Tone; itemId: ItemId | null; seconds: number; total: number;
    pickup?: { count: number; stowed: number; latest: number };
    takeBack: number | null; said?: string[]; group: ToastInput['group'];
  }[] = [];
  private nextId = 1;

  add(input: ToastInput): void {
    if (input.group) this.entries = this.entries.filter((entry) => entry.group !== input.group);
    // A drop came back: its own note, with its offer, is done.
    const undoes = input.undoes;
    if (undoes) this.entries = this.entries.filter((entry) => entry.takeBack === null || !undoes.includes(entry.takeBack));
    // Consecutive handfuls share one slip. Keep the actual gain for the brief cue
    // above the player, even when the amounts were identical.
    const pickup = input.pickup;
    if (pickup && input.itemId) {
      const index = this.entries.findIndex(entry => entry.itemId === input.itemId && entry.pickup);
      if (index >= 0) {
        const entry = this.entries.splice(index, 1)[0]!;
        const previous = entry.pickup!;
        const count = previous.count + pickup.count;
        const stowed = previous.stowed + pickup.stowed;
        entry.pickup = { count, stowed, latest: pickup.count };
        entry.text = pickupToast(input.itemId, count, stowed).text;
        entry.seconds = entry.total;
        this.entries.push(entry);
        return;
      }
    }
    // The same line again restarts its clock instead of stacking up. A drop's note is its own: each has its own way back.
    const existing = !pickup && input.takeBack === undefined && !input.group
      ? this.entries.find((entry) => !entry.pickup && !entry.group && entry.text === input.text && entry.takeBack === null) : undefined;
    if (existing) {
      existing.seconds = existing.total;
      return;
    }
    const total = pickup ? PICKUP_SECONDS : TOAST_SECONDS[input.tone];
    this.entries.push({
      id: this.nextId, text: input.text, tone: input.tone, group: input.group, itemId: input.itemId ?? null, seconds: total, total, takeBack: input.takeBack ?? null,
      ...(pickup ? { pickup: { ...pickup, latest: pickup.count } } : {}),
      ...(input.said ? { said: input.said } : {}),
    });
    this.nextId += 1;
    if (this.entries.length > MAXIMUM_TOASTS) this.entries.splice(0, this.entries.length - MAXIMUM_TOASTS);
  }

  addAll(inputs: readonly ToastInput[]): void {
    for (const input of inputs) this.add(input);
  }

  update(frameSeconds: number): void {
    for (const entry of this.entries) entry.seconds -= frameSeconds;
    this.entries = this.entries.filter((entry) => entry.seconds > 0);
  }

  clear(): void {
    this.entries = [];
  }

  /**
   * Oldest first. `standing` says whether a drop may still be taken back (`standingDrop`): a note offers it only
   * while it may, and the newest such note has the key. Left out: no note offers anything.
   */
  models(standing?: (dropId: number) => boolean): ToastModel[] {
    const offering = standing ? this.entries.filter((entry) => entry.takeBack !== null && standing(entry.takeBack)) : [];
    const newest = offering.at(-1);
    return this.entries.map((entry) => ({
      id: entry.id, text: entry.text, tone: entry.tone, itemId: entry.itemId,
      life: Math.round((entry.seconds / entry.total) * 10) / 10,
      ...(entry.pickup && entry.itemId ? { pickup: {
        name: itemName(entry.itemId), count: entry.pickup.count,
        destination: destination(entry.pickup.count, entry.pickup.stowed),
        latest: entry.total - entry.seconds < HANDFUL_SECONDS ? entry.pickup.latest : 0,
      } } : {}),
      ...(entry.said ? { said: entry.said } : {}),
      ...(entry.takeBack !== null && offering.includes(entry) ? { action: takeBackAction(entry.takeBack, entry === newest) } : {}),
    }));
  }
}
