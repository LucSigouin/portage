import type { IslandId, ItemId, NodeId, NpcId, ObjectiveDefinition, QuestId } from '../data/types.ts';
import { gateOffset } from '../data/gate.ts';
import { STOCK_FOOD_IDS } from '../data/items.ts';
import { NODE_IDS } from '../data/nodes.ts';
import { MAIN_QUESTS, QUESTS, QUEST_LIST, QUEST_WORDS, STEPS_ADDED, WATER_PLACES, fillPlaceWords } from '../data/quests.ts';
import type { WaterName } from '../data/quests.ts';
import { islandCharted } from './charted.ts';
import { markBeaconLit } from './lastact.ts';
import { connectedPlayers, countHeld, countInStacks, emit, grantItems, ingredientsUsed, removeFromStacks } from './inventory.ts';
import { afterQuestAccepted, afterQuestCompleted } from './tracking.ts';
import type { GameState, PlayerState, QuestState } from './types.ts';

/**
 * A quest's words as this crew reads them now (call B, `data/quests.ts`): a place is Tom's description of it until its
 * name is on the crew's map, then its name. A water is named once any place on it is. The map is the crew's, so every
 * crewmate reads the same card.
 */
export function questWords(state: GameState, questId: QuestId): { description: string; objectives: string[] } {
  const words = QUEST_WORDS[questId];
  const named = (kind: 'place' | 'water', id: string): boolean => (kind === 'place'
    ? islandCharted(state, id as IslandId)
    : (WATER_PLACES[id as WaterName] ?? []).some((islandId) => islandCharted(state, islandId)));
  return {
    description: fillPlaceWords(words.description, named),
    objectives: words.objectives.map((text) => fillPlaceWords(text, named)),
  };
}

/** The count at which an objective is done. */
export function objectiveRequired(objective: ObjectiveDefinition): number {
  switch (objective.type) {
    case 'have_item':
    case 'craft':
    case 'deliver':
    case 'bottles':
    case 'smoke':
    case 'caches':
      return objective.count;
    case 'stock':
      return objective.stockFood + objective.cleanWater;
    default:
      return 1;
  }
}

/** True once a node's first action has been used up for good. */
export function nodeUsed(state: GameState, nodeId: NodeId): boolean {
  const nodeState = state.nodes[nodeId];
  return nodeState !== undefined && nodeState.readyAt[0] === null;
}

/**
 * Progress of an objective read straight from the state, or null for
 * objectives that only advance through events (craft, sleep, talk). Quests
 * are the crew's: any player standing there, holding it or wearing it counts.
 */
function measuredProgress(state: GameState, id: QuestId, objective: ObjectiveDefinition): number | null {
  switch (objective.type) {
    case 'bail':
      return state.canoe.waterLevel <= objective.waterAtMost ? 1 : 0;
    case 'land':
      return state.players.some((player) => player.mode === 'foot' && player.islandId === objective.islandId) ? 1 : 0;
    case 'have_item':
      return Math.min(objective.count, countHeld(state, objective.itemId) + ingredientsUsed(state, id, objective));
    case 'deliver':
      return Math.min(objective.count, countHeld(state, objective.itemId));
    case 'have_tool':
      return state.tools.includes(objective.toolId) ? 1 : 0;
    case 'hull':
      return state.canoe.hullTier >= objective.tier ? 1 : 0;
    case 'attachment':
      return state.canoe.attachments.includes(objective.attachmentId) ? 1 : 0;
    case 'portage_gate':
      // The dam closes the whole channel. Only a crew afloat on the far side counts,
      // even if they crossed before this quest opened. The one-use chest also proves
      // a visit to Chopping Block in saves from before the dam.
      return nodeUsed(state, NODE_IDS.atticChest) || (!state.canoe.beached
        && state.players.some(player => player.mode === 'canoe') && gateOffset(state.canoe.position) > 0) ? 1 : 0;
    case 'enter_region':
      // A region is a water, and it is entered by canoe: aboard and afloat. A walker's region follows the nearest
      // water (`step.ts`, `updateSurroundings`), and standing in the woods beside a lake is not crossing into it.
      return state.players.some((player) => player.regionId === objective.regionId && player.mode === 'canoe' && !state.canoe.beached) ? 1 : 0;
    case 'node':
      return nodeUsed(state, objective.nodeId) ? 1 : 0;
    case 'stock': {
      let stockFood = 0;
      for (const itemId of STOCK_FOOD_IDS) stockFood += countInStacks(state.canoe.cargo, itemId);
      return Math.min(objective.stockFood, stockFood)
        + Math.min(objective.cleanWater, countInStacks(state.canoe.cargo, 'clean_water'));
    }
    case 'bottles':
      return Math.min(objective.count, state.bottlesFound.length);
    case 'smoke':
      return Math.min(objective.count, state.statistics.smokedCount);
    case 'caches':
      return Math.min(objective.count, state.statistics.cachesHauled);
    case 'craft':
    case 'sleep':
    case 'talk':
      return null;
  }
}

export function createQuestStates(): Record<QuestId, QuestState> {
  const quests = {} as Record<QuestId, QuestState>;
  for (const definition of QUEST_LIST) {
    let status: QuestState['status'];
    if (definition.kind === 'main') status = definition.order === 1 ? 'active' : 'locked';
    else if (definition.autoStart) status = 'active';
    else status = definition.requiresQuests.length === 0 ? 'available' : 'locked';
    quests[definition.id] = { status, progress: definition.objectives.map(() => 0) };
  }
  return quests;
}

/**
 * A game saved before a step was added (`STEPS_ADDED`) is one count short for its quest. The count goes in where the
 * step did, so nothing done is lost and nothing is read past the row's end. A quest already finished stays finished,
 * with the new step ticked: nobody is sent back for a part. No save version is raised for it: the shape is the same.
 */
export function fitQuestProgress(state: GameState): void {
  for (const [questId, at] of Object.entries(STEPS_ADDED) as [QuestId, number][]) {
    const quest = state.quests[questId];
    if (!quest || quest.progress.length !== QUESTS[questId].objectives.length - 1) continue;
    const objective = QUESTS[questId].objectives[at];
    const alreadyAcross = objective.type === 'portage_gate' && gateOffset(state.canoe.position) > 0;
    quest.progress.splice(at, 0, quest.status === 'completed' || alreadyAcross ? objectiveRequired(objective) : 0);
  }
}

export function objectivesDone(state: GameState, questId: QuestId): boolean {
  const definition = QUESTS[questId];
  const progress = state.quests[questId].progress;
  return definition.objectives.every((objective, index) => progress[index] >= objectiveRequired(objective));
}

/**
 * True when a quest-gated node action may be used: the quest is active and
 * every other objective is done.
 */
export function questGateOpen(state: GameState, questId: QuestId, nodeId: NodeId): boolean {
  if (state.quests[questId].status !== 'active') return false;
  const definition = QUESTS[questId];
  const progress = state.quests[questId].progress;
  return definition.objectives.every((objective, index) =>
    (objective.type === 'node' && objective.nodeId === nodeId) || progress[index] >= objectiveRequired(objective));
}

/** True while a quest is open: given to the crew and not yet handed in. */
const isOpen = (questState: QuestState): boolean => questState.status === 'active' || questState.status === 'ready';

/**
 * Whether a step is remembered before its quest is given. Everything is, a craft too: pitch cooked before "Stop
 * the leak" opens counts toward "Cook pitch" (Luc's list, line 6; review finding 14). Two kinds of step belong to
 * the quest's own time: a hand-over (checked live, when the quest asks) and sleep ("sleep at the lean-to"), which
 * can be done again any night, so it can never strand a quest.
 */
const countsBeforeGiven = (objective: ObjectiveDefinition): boolean =>
  objective.type !== 'deliver' && objective.type !== 'sleep';

function setProgress(state: GameState, questId: QuestId, index: number, value: number): void {
  const questState = state.quests[questId];
  if (questState.progress[index] === value) return;
  const advanced = value > questState.progress[index];
  questState.progress[index] = value;
  // A quest the crew has not been given yet remembers in silence. It tells them when it is given.
  if (advanced && isOpen(questState)) {
    const objective = QUESTS[questId].objectives[index];
    // Only a newly salvaged part, never the list of steps read out when a quest opens.
    const signal = questId === 'voices' && objective.type === 'have_item' && objective.madeInto
      && 'attachmentId' in objective.madeInto && objective.madeInto.attachmentId === 'radio'
      && state.flags.tink_gave_wrench && !state.flags.tink_signal && !state.flags.tom_found && !state.flags.beacon_lit
      && !state.canoe.attachments.includes('radio');
    if (signal) state.flags.tink_signal = true;
    emit(state, {
      type: 'quest_advanced', questId, objectiveIndex: index, progress: value,
      required: objectiveRequired(objective), ...(signal && { tinkSignal: true as const }),
    });
  }
}

/**
 * A quest has just been given: say which steps it already carries (done
 * before it was given), so the quest log and the toasts show them ticked.
 */
function announceCarriedProgress(state: GameState, questId: QuestId): void {
  const definition = QUESTS[questId];
  definition.objectives.forEach((objective, index) => {
    const progress = state.quests[questId].progress[index];
    if (progress > 0) {
      emit(state, { type: 'quest_advanced', questId, objectiveIndex: index, progress, required: objectiveRequired(objective) });
    }
  });
}

/**
 * Who a quest pays when nobody in particular finished it (the tick found it
 * done): the first player aboard, or the first player.
 */
function defaultActor(state: GameState): PlayerState {
  const present = connectedPlayers(state);
  return present.find((player) => player.mode === 'canoe') ?? present[0] ?? state.players[0];
}

function completeQuest(state: GameState, questId: QuestId, actor: PlayerState): void {
  const definition = QUESTS[questId];
  state.quests[questId].status = 'completed';
  for (const objective of definition.objectives) {
    if (objective.type !== 'deliver') continue;
    // The delivery comes out of the actor's backpack, then the cargo, then the rest of the crew's backpacks.
    let remaining = objective.count - removeFromStacks(actor.backpack, objective.itemId, objective.count);
    if (remaining > 0) remaining -= removeFromStacks(state.canoe.cargo, objective.itemId, remaining);
    for (const player of connectedPlayers(state)) {
      if (remaining > 0 && player !== actor) remaining -= removeFromStacks(player.backpack, objective.itemId, remaining);
    }
    emit(state, { type: 'item_lost', itemId: objective.itemId, count: objective.count });
  }
  for (const flag of definition.rewards.flags) state.flags[flag] = true;
  const leftover = grantItems(state, actor, definition.rewards.items);
  if (leftover.length > 0) {
    state.pendingRewards.push(...leftover);
    emit(state, { type: 'rewards_pending' });
  }
  emit(state, { type: 'quest_completed', questId });
  if (definition.kind === 'main') {
    const next = MAIN_QUESTS.find((candidate) => candidate.order === definition.order + 1);
    if (next) {
      state.quests[next.id].status = 'active';
      emit(state, { type: 'quest_started', questId: next.id });
      announceCarriedProgress(state, next.id);
    } else {
      state.nodes[NODE_IDS.beaconLamp] = { readyAt: [null], leftover: [] };
      emit(state, { type: 'game_completed' });
      emit(state, { type: 'autosave_requested', reason: 'landing' });
      markBeaconLit(state);
    }
  }
  afterQuestCompleted(state, questId);
}

/**
 * Re-read every quest from the state: unlock, advance, ready and complete.
 * `actor` is the player whose action called for it; a quest that completes
 * here pays them.
 */
export function updateQuests(state: GameState, actor: PlayerState = defaultActor(state)): void {
  fitQuestProgress(state);
  // A completion can unlock or finish the next quest, so loop until settled.
  for (let pass = 0; pass < QUEST_LIST.length; pass += 1) {
    let changed = false;
    for (const definition of QUEST_LIST) {
      const questState = state.quests[definition.id];
      if (questState.status === 'completed') continue;
      if (questState.status === 'locked' && definition.kind === 'side'
        && definition.requiresQuests.every((required) => state.quests[required].status === 'completed')) {
        questState.status = 'available';
        changed = true;
      }
      // Meeting a giver reveals only what they can offer now. This also handles a
      // follow-up unlocked by a hand-in while the conversation is still open.
      if (questState.status === 'available' && !questState.offered && definition.giver
        && state.players.some(p => p.connected && p.dialogue?.npcId === definition.giver)) {
        questState.offered = true;
      }
      // The one rule: every quest that is not finished keeps its own record from the first moment of the game,
      // whether or not it has been given yet. A step done early is already ticked when the quest arrives.
      // The exceptions are in `countsBeforeGiven`.
      definition.objectives.forEach((objective, index) => {
        if (!isOpen(questState) && !countsBeforeGiven(objective)) return;
        const measured = measuredProgress(state, definition.id, objective);
        if (measured === null) return;
        // Deliveries are checked live. Everything else latches.
        const value = objective.type === 'deliver' ? measured : Math.max(questState.progress[index], measured);
        setProgress(state, definition.id, index, value);
      });
      if (!isOpen(questState)) continue;
      const done = objectivesDone(state, definition.id);
      if (done && definition.autoComplete) {
        completeQuest(state, definition.id, actor);
        changed = true;
      } else if (done && questState.status === 'active') {
        questState.status = 'ready';
        emit(state, { type: 'quest_ready', questId: definition.id });
      } else if (!done && questState.status === 'ready') {
        questState.status = 'active';
      }
    }
    if (!changed) break;
  }
}

function advanceEventObjectives(state: GameState, matches: (objective: ObjectiveDefinition) => boolean, amount: number): void {
  for (const definition of QUEST_LIST) {
    const questState = state.quests[definition.id];
    if (questState.status === 'completed') continue;
    definition.objectives.forEach((objective, index) => {
      if (!matches(objective)) return;
      if (!isOpen(questState) && !countsBeforeGiven(objective)) return;
      setProgress(state, definition.id, index, Math.min(objectiveRequired(objective), questState.progress[index] + amount));
    });
  }
}

export function notifyCrafted(state: GameState, itemId: ItemId, count: number): void {
  advanceEventObjectives(state, (objective) => objective.type === 'craft' && objective.itemIds.includes(itemId), count);
}

export function notifySlept(state: GameState): void {
  advanceEventObjectives(state, (objective) => objective.type === 'sleep', 1);
}

export function notifyTalked(state: GameState, npcId: NpcId): void {
  advanceEventObjectives(state, (objective) => objective.type === 'talk' && objective.npcId === npcId, 1);
}

/** Accept an offered side quest. Returns false when it is not on offer. */
export function acceptQuest(state: GameState, questId: QuestId, actor: PlayerState): boolean {
  const quest = state.quests[questId];
  if (quest.status !== 'available' || !quest.offered) return false;
  delete quest.offered;
  quest.status = 'active';
  afterQuestAccepted(actor, questId);
  emit(state, { type: 'quest_started', questId });
  announceCarriedProgress(state, questId);
  updateQuests(state, actor);
  return true;
}

/** Hand in a ready quest. Returns false when its objectives are not all met. */
export function turnInQuest(state: GameState, questId: QuestId, actor: PlayerState): boolean {
  updateQuests(state, actor);
  if (state.quests[questId].status !== 'ready') return false;
  completeQuest(state, questId, actor);
  updateQuests(state, actor);
  return true;
}
