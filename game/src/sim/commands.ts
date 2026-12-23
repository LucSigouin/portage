import type { DialogueCondition, DialogueEffect, DialogueOption, ItemAmount, NpcId } from '../data/types.ts';
import { NPCS } from '../data/dialogue.ts';
import { NODES_BY_ID } from '../data/nodes.ts';
import { ITEMS, isStackable } from '../data/items.ts';
import { QUESTS } from '../data/quests.ts';
import { TUNING } from '../data/tuning.ts';
import { ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import { beachCanoe } from './canoe.ts';
import { updateChart } from './charted.ts';
import { PUT_IN, canoeAtPutIn, faceFirstLanding } from './putin.ts';
import { buildCamp, packCamp, placeCamp, unpackCamp } from './camp.ts';
import { craft, failure, success, toolAlreadyOwned } from './crafting.ts';
import { askToBuild, castVote } from './vote.ts';
import { PICK_UP_ACTION, boardingDistance, completeHarvest, disembarkSpot, findInteractable, stepAshore } from './interact.ts';
import {
  addToStacks, cargoAccessible, countAccessible, countInStacks, emit, emptyMissing, freeSeat, grantItems,
  hasAttachment, hasTool, playerOf, removeFromStacks, slotsOf, spendItems, stacksOf,
} from './inventory.ts';
import { assignQuick, moveQuick } from './quickslots.ts';
import { discardRefusal, moveTool } from './inventory.ts';
import { takePaddle } from './crossing.ts';
import { dadAtCairn } from './lastact.ts';
import { canSwimOut } from './swimout.ts';
import { returnLostGifts } from './keepsakes.ts';
import { paintCanoe } from './finishes.ts';
import { readPilot } from './pilot.ts';
import { acceptQuest, notifyTalked, turnInQuest, updateQuests } from './quests.ts';
import { readyRod, rodInput } from './fishing.ts';
import { sleep, sleepBlocked } from './survival.ts';
import { setTracked } from './tracking.ts';
import { clearPing, placePing } from './pings.ts';
import { dropFromStacks, takeBack } from './takeback.ts';
import { give } from './give.ts';
import { pinBuild, pinRecipe } from './pins.ts';
import { liftCanoe, portageRefusal, setDownCanoe } from './portage.ts';
import type { Command, CommandResult, Container, GameState, PlayerId, PlayerState } from './types.ts';
import { onBridge } from '../data/road.ts';
import { groundHeight, islandAt, regionAt, terrainHeight } from './world.ts';

const otherContainer = (container: Container): Container => (container === 'backpack' ? 'cargo' : 'backpack');

function conditionHolds(state: GameState, condition: DialogueCondition | undefined): boolean {
  if (!condition) return true;
  if (condition.flags?.some((flag) => !state.flags[flag])) return false;
  if (condition.notFlags?.some((flag) => state.flags[flag])) return false;
  if (condition.quests?.some(({ questId, statuses }) => !statuses.includes(state.quests[questId].status))) return false;
  return true;
}

/** The dialogue options on offer to a player right now, in order. Indexes match `choose_dialogue_option`. */
export function visibleDialogueOptions(state: GameState, player: PlayerState): DialogueOption[] {
  if (!player.dialogue) return [];
  const node = NPCS[player.dialogue.npcId].nodes[player.dialogue.nodeId];
  return node.options.filter((option) => conditionHolds(state, option.condition));
}

function npcInReach(player: PlayerState, npcId: NpcId): boolean {
  if (player.dialogue?.npcId === npcId) return true;
  const npc = NPCS[npcId];
  if (player.mode !== 'foot' || player.islandId !== npc.islandId) return false;
  const position = spotPosition(ISLANDS_BY_ID[npc.islandId], npc.spot);
  return Math.hypot(position.x - player.position.x, position.z - player.position.z) <= TUNING.foot.npcRange;
}

function applyDialogueEffect(state: GameState, player: PlayerState, effect: DialogueEffect): void {
  switch (effect.type) {
    case 'set_flag':
      if (effect.flag === 'tom_found' && !state.flags.tom_found) emit(state, { type: 'tom_met' });
      state.flags[effect.flag] = true;
      break;
    case 'give_items': {
      const leftover = grantItems(state, player, effect.items);
      if (leftover.length > 0) {
        state.pendingRewards.push(...leftover);
        emit(state, { type: 'rewards_pending' });
      }
      break;
    }
    case 'accept_quest':
      acceptQuest(state, effect.questId, player);
      break;
    case 'turn_in_quest':
      turnInQuest(state, effect.questId, player);
      break;
  }
}

function closeDialogue(state: GameState, player: PlayerState): void {
  if (!player.dialogue) return;
  emit(state, { type: 'dialogue_closed', npcId: player.dialogue.npcId }, player);
  player.dialogue = null;
}

/** True when open water is within a couple of steps. */
function waterInReach(player: PlayerState): boolean {
  if (player.mode === 'canoe') return true;
  const { x, z } = player.position;
  if (onBridge(x, z)) return false;
  for (let step = 0; step < 8; step += 1) {
    const angle = (step / 8) * 2 * Math.PI;
    if (terrainHeight(x + Math.sin(angle) * 2.5, z - Math.cos(angle) * 2.5) < -0.1) return true;
  }
  return terrainHeight(x, z) < 0;
}

function moveStacks(state: GameState, player: PlayerState, from: Container, itemId: ItemAmount['itemId'], count: number): number {
  const to = otherContainer(from);
  const available = Math.min(count, countInStacks(stacksOf(state, player, from), itemId));
  if (available <= 0) return 0;
  const leftover = addToStacks(stacksOf(state, player, to), slotsOf(state, to), itemId, available);
  const moved = available - leftover;
  removeFromStacks(stacksOf(state, player, from), itemId, moved);
  return moved;
}

function consume(
  state: GameState, player: PlayerState, itemId: ItemAmount['itemId'], asDrink: boolean,
  fill?: Extract<Command, { type: 'consume_stack' | 'use_quick' }>,
): CommandResult {
  const definition = ITEMS[itemId];
  if (!definition) return failure('unknown_id');
  if (!definition.edible || definition.isDrink !== asDrink) return failure(asDrink ? 'not_drinkable' : 'not_edible');
  let count = 1;
  if (fill?.type === 'use_quick') {
    const quick = player.quickSlots;
    const stack = quick?.[fill.slot];
    if (!quick || !stack || stack.itemId !== itemId || stack.count <= 0) return failure('item_not_held');
    if (--stack.count === 0) quick[fill.slot] = null;
    if (!quick.some(Boolean)) delete player.quickSlots;
  } else if (fill) {
    // Recheck the slot on the host. A crewmate may have moved the stack since the menu opened.
    if (fill.from === 'cargo' && !cargoAccessible(state, player)) return failure('not_at_canoe');
    const stacks = stacksOf(state, player, fill.from);
    const stack = stacks[fill.slot];
    if (!stack || stack.itemId !== itemId || stack.count < 1) return failure('item_not_held');
    const meter = asDrink ? 'thirst' : 'hunger';
    if (Math.round(player[meter]) >= 100) return failure('already_full');
    count = Math.min(stack.count, Math.ceil((100 - player[meter]) / definition.edible[meter]));
    stack.count -= count;
    if (stack.count === 0) stacks.splice(fill.slot, 1);
  } else {
    if (countAccessible(state, player, itemId) < 1) return failure('item_not_held');
    spendItems(state, player, [{ itemId, count: 1 }]);
  }
  player.hunger = Math.min(100, player.hunger + count * definition.edible.hunger);
  player.thirst = Math.min(100, player.thirst + count * definition.edible.thirst);
  player.energy = Math.max(1, Math.min(100, player.energy + count * definition.edible.energy));
  emit(state, asDrink ? { type: 'drank', itemId } : { type: 'ate', itemId }, player);
  return success([], [{ itemId, count }]);
}

/** Commands that still work while a conversation is open. */
const DIALOGUE_COMMANDS: Command['type'][] = [
  'choose_dialogue_option', 'end_dialogue', 'track_quest', 'set_difficulty', 'accept_quest', 'turn_in_quest',
];

/** Commands a player lying down can send without getting up. */
const BED_COMMANDS: Command['type'][] = ['sleep', 'wake', 'track_quest', 'set_difficulty'];

/**
 * Run one discrete command for one player (player 0 unless `playerId` says
 * otherwise). Always returns a typed result: on failure a machine-readable
 * reason, and what is missing when that applies.
 */
export function dispatch(state: GameState, command: Command, playerId: PlayerId = 0): CommandResult {
  const player = playerOf(state, playerId);
  // A stale seat after a crew change cannot act for someone else.
  if (player.id !== playerId && (command.type === 'build_camp' || command.type === 'pack_camp'
    || command.type === 'place_camp' || command.type === 'unpack_camp' || command.type === 'paint_canoe' || command.type === 'assign_quick' || command.type === 'read_pilot'
    || command.type === 'move_quick' || command.type === 'use_quick'
    || command.type === 'move_stack' || command.type === 'consume_stack' || command.type === 'ring_bell')) {
    return failure('no_such_crewmate');
  }
  if (command.type === 'fish' && player.id !== playerId) return failure('no_such_crewmate');
  // Nobody acts for a player who is away.
  if (!player.connected) return failure('player_away');
  // A mark on the map: it works from a bed and in a talk, and gets nobody up.
  if (command.type === 'ping') return placePing(state, player, command.x, command.z);
  if (command.type === 'clear_ping') return clearPing(state, command.playerId);
  if (player.dialogue && !DIALOGUE_COMMANDS.includes(command.type)) return failure('in_dialogue');
  // Doing anything else gets a waiting sleeper up.
  if (player.asleep && !BED_COMMANDS.includes(command.type)) player.asleep = false;
  const canoe = state.canoe;
  // The carry: a carrier's hands are on the canoe, and a carried canoe takes nobody aboard (`portage.ts`).
  const carrying = portageRefusal(state, player, command.type);
  if (carrying) return failure(carrying);

  switch (command.type) {
    case 'portage_lift':
      return liftCanoe(state, player);
    case 'portage_set_down':
      return setDownCanoe(state, player);
    case 'craft':
      return craft(state, player, command.recipeId, command.count ?? 1);
    case 'build_camp':
      return buildCamp(state, player, command.station);
    case 'pack_camp':
      return packCamp(state, player, command.station);
    case 'place_camp':
      return placeCamp(state, player, command);
    case 'unpack_camp':
      return unpackCamp(state, player);
    case 'paint_canoe':
      return paintCanoe(state, player, command.finish);
    case 'read_pilot':
      return readPilot(state, player, command.page);
    // A build on the canoe: at once alone, by the crew's vote with two or more here (`vote.ts`).
    case 'upgrade_hull':
    case 'build_attachment':
      return askToBuild(state, player, command);
    case 'vote_build':
      return castVote(state, player, command.yes);

    case 'stow_backpack': {
      if (!cargoAccessible(state, player)) return failure('not_at_canoe');
      const moved: ItemAmount[] = [];
      for (const stack of player.backpack.map((entry) => ({ ...entry }))) {
        const count = moveStacks(state, player, 'backpack', stack.itemId, stack.count);
        if (count > 0) moved.push({ itemId: stack.itemId, count });
      }
      if (moved.length === 0 && player.backpack.length > 0) return failure('inventory_full');
      updateQuests(state, player);
      return success(moved);
    }
    case 'move_stack': {
      const { from, slot, to, itemId } = command;
      if (from === 'cargo' && !cargoAccessible(state, player)) return failure('not_at_canoe');
      const stacks = stacksOf(state, player, from);
      if (!Number.isInteger(slot) || !Number.isInteger(to) || to < 0 || to >= slotsOf(state, from)) return failure('invalid_amount');
      if (!stacks[slot] || stacks[slot].itemId !== itemId) return failure('item_not_held');
      // Saved inventories are dense. Occupied tiles swap, any spare tile moves the stack to the end.
      if (to >= stacks.length) stacks.push(stacks.splice(slot, 1)[0]);
      else [stacks[slot], stacks[to]] = [stacks[to], stacks[slot]];
      return success();
    }
    case 'transfer': {
      if (!ITEMS[command.itemId] || !isStackable(command.itemId)) return failure('unknown_id');
      if (!Number.isInteger(command.count) || command.count < 1) return failure('invalid_amount');
      if (!cargoAccessible(state, player)) return failure('not_at_canoe');
      if (countInStacks(stacksOf(state, player, command.from), command.itemId) < 1) return failure('item_not_held');
      const count = moveStacks(state, player, command.from, command.itemId, command.count);
      if (count === 0) return failure('inventory_full');
      updateQuests(state, player);
      return success([{ itemId: command.itemId, count }]);
    }
    case 'discard': {
      // A tool, a key item and what an open quest still asks for are never dropped: each says why.
      const kept = ITEMS[command.itemId] ? discardRefusal(state, command.itemId, command.count) : null;
      if (kept) return failure(kept);
      if (!ITEMS[command.itemId] || !isStackable(command.itemId)) return failure('unknown_id');
      if (!Number.isInteger(command.count) || command.count < 1) return failure('invalid_amount');
      if (command.from === 'cargo' && !cargoAccessible(state, player)) return failure('not_at_canoe');
      // The rules remember the drop for a few seconds: `take_back` puts it where it was (`takeback.ts`).
      const dropped = dropFromStacks(state, player, command.from, command.itemId, command.count);
      if (!dropped) return failure('item_not_held');
      emit(state, { type: 'item_lost', itemId: command.itemId, count: dropped.count, dropId: dropped.id }, player);
      return success([], [{ itemId: command.itemId, count: dropped.count }]);
    }
    case 'take_back':
      return takeBack(state, player, command.drop);
    case 'give':
      return give(state, player, command.to, command.itemId, command.count);

    case 'ring_bell':
      if (findInteractable(state, player)?.kind !== 'bell') return failure('nothing_in_reach');
      emit(state, { type: 'bell_rung' });
      return success();
    case 'use_quick':
    case 'consume_stack':
      return consume(state, player, command.itemId, ITEMS[command.itemId]?.isDrink, command);
    case 'eat':
      return consume(state, player, command.itemId, false);
    case 'drink':
      return consume(state, player, command.itemId, true);
    case 'fill_water': {
      if (!Number.isInteger(command.count) || command.count < 1) return failure('invalid_amount');
      if (!hasTool(state, 'bailing_can')) {
        const missing = emptyMissing();
        missing.tools.push('bailing_can');
        return failure('missing_requirements', missing);
      }
      if (!waterInReach(player)) return failure('no_water_in_reach');
      const leftover = grantItems(state, player, [{ itemId: 'dirty_water', count: command.count }]);
      const filled = command.count - (leftover[0]?.count ?? 0);
      if (filled === 0) return failure('inventory_full');
      return success([{ itemId: 'dirty_water', count: filled }]);
    }
    case 'scavenge': {
      const target = findInteractable(state, player);
      if (!target || target.kind !== 'node') return failure('nothing_in_reach');
      // A crew may have moved the canoe or raised the load while the guest
      // worked the winch. Never spend a delayed action on a different find.
      if (command.expectedNode !== undefined && (target.nodeId !== command.expectedNode
        || target.actionIndex === PICK_UP_ACTION)) return failure('nothing_in_reach');
      if (!target.available) {
        if (!target.missing) return failure('quest_not_ready');
        emit(state, { type: 'harvest_blocked', nodeId: target.nodeId, missing: target.missing }, player);
        return failure('missing_requirements', target.missing);
      }
      const definition = NODES_BY_ID[target.nodeId];
      if (target.actionIndex !== PICK_UP_ACTION) {
        // Effort is refused when it would leave too little energy, so it never causes a fail.
        const energyCost = definition.actions[target.actionIndex].energyCost;
        if (energyCost > 0 && player.energy < TUNING.survival.minimumEnergyToExert + energyCost) return failure('too_tired');
      }
      if (definition.typeId === 'fishing_spot' && target.actionIndex !== PICK_UP_ACTION) {
        player.fishing ??= readyRod(target.nodeId);
        return success();
      }
      emit(state, { type: 'harvest_started', nodeId: target.nodeId, actionIndex: target.actionIndex }, player);
      return success(completeHarvest(state, player, definition, target.actionIndex));
    }
    case 'sleep': {
      if (player.asleep) return success();
      const blocked = sleepBlocked(state, player);
      if (blocked) return failure(blocked);
      sleep(state, player);
      return success();
    }
    case 'wake':
      player.asleep = false;
      return success();

    case 'board': {
      if (player.mode === 'canoe') return failure('already_aboard');
      const hullDistance = boardingDistance(state, player.position.x, player.position.z);
      // In reach of the hull, or left behind by the crew and wading: they swim out to it (`swimout.ts`).
      if (hullDistance > TUNING.canoe.boardRange && !canSwimOut(state, player, hullDistance)) return failure('not_at_canoe');
      if (canoeAtPutIn(state) && !state.players.some((member) => member.mode === 'canoe')) faceFirstLanding(state);
      if (player.bailing) {
        player.exerting = player.bailing = false;
        canoe.bailing = state.players.some((member) => member.bailing);
      }
      player.seat = freeSeat(state);
      player.mode = 'canoe';
      player.islandId = null;
      player.position.x = canoe.position.x;
      player.position.y = canoe.position.y;
      player.position.z = canoe.position.z;
      player.heading = canoe.heading;
      player.regionId = regionAt(canoe.position.x, canoe.position.z).id;
      delete player.leap;
      player.running = false;
      emit(state, { type: 'boarded' }, player);
      return success();
    }
    case 'disembark': {
      if (player.mode !== 'canoe') return failure('not_aboard');
      const landing = disembarkSpot(state);
      if (!landing) return failure('no_shore_in_reach');
      // If nobody pushed off, lay the hull back along the granite. The inspection
      // spot is beside this gunwale, not beside the bow swung out for paddling.
      if (canoeAtPutIn(state) && !state.players.some((other) => other !== player && other.mode === 'canoe')) {
        canoe.heading = PUT_IN.canoe.heading;
        canoe.pitch = PUT_IN.canoe.pitch;
      }
      // Stepping out pulls the canoe up. Anyone still aboard can paddle it off again.
      beachCanoe(state);
      canoe.sailRaised = false;
      canoe.bailing = false;
      player.mode = 'foot';
      player.seat = null;
      player.exerting = false;
      player.paddling = false;
      player.bailing = false;
      const spot = stepAshore(state, player, landing);
      player.position.x = spot.x;
      player.position.z = spot.z;
      player.position.y = groundHeight(spot.x, spot.z);
      player.islandId = islandAt(spot.x, spot.z);
      player.regionId = regionAt(spot.x, spot.z).id;
      canoe.lastLanding = { ...canoe.lastBeached, islandId: player.islandId ?? canoe.lastBeached.islandId };
      emit(state, { type: 'landed', islandId: player.islandId }, player);
      updateChart(state, player);
      emit(state, { type: 'autosave_requested', reason: 'landing' });
      updateQuests(state, player);
      return success();
    }

    case 'talk': {
      const npc = NPCS[command.npcId];
      if (!npc) return failure('unknown_id');
      if (!npcInReach(player, command.npcId)) return failure('npc_out_of_reach');
      if (command.npcId === 'dad' && !dadAtCairn(state)) return failure('quest_not_ready');
      const entry = npc.entries.find((candidate) => conditionHolds(state, candidate.condition));
      if (!entry) return failure('npc_out_of_reach');
      player.dialogue = { npcId: command.npcId, nodeId: entry.nodeId };
      emit(state, { type: 'dialogue_opened', npcId: command.npcId }, player);
      emit(state, { type: 'spoken', npcId: command.npcId, nodeId: entry.nodeId }, player);
      // A one-time gift of theirs that is gone comes back with the word (sim/keepsakes.ts).
      returnLostGifts(state, command.npcId, player);
      notifyTalked(state, command.npcId);
      updateQuests(state, player);
      return success();
    }
    case 'choose_dialogue_option': {
      if (!player.dialogue) return failure('no_dialogue_open');
      const option = visibleDialogueOptions(state, player)[command.optionIndex];
      if (!option) return failure('invalid_option');
      const { npcId, nodeId } = player.dialogue;
      emit(state, { type: 'spoken', npcId, nodeId, optionIndex: NPCS[npcId].nodes[nodeId].options.indexOf(option) }, player);
      for (const effect of option.effects ?? []) applyDialogueEffect(state, player, effect);
      if (option.next === null) closeDialogue(state, player);
      else {
        player.dialogue.nodeId = option.next;
        emit(state, { type: 'spoken', npcId, nodeId: option.next }, player);
      }
      updateQuests(state, player);
      return success();
    }
    case 'end_dialogue':
      if (!player.dialogue) return failure('no_dialogue_open');
      closeDialogue(state, player);
      return success();

    case 'accept_quest': {
      const definition = QUESTS[command.questId];
      if (!definition) return failure('unknown_id');
      if (state.quests[command.questId].status !== 'available') return failure('quest_not_available');
      if (definition.giver && !npcInReach(player, definition.giver)) return failure('npc_out_of_reach');
      return acceptQuest(state, command.questId, player) ? success() : failure('quest_not_available');
    }
    case 'turn_in_quest': {
      const definition = QUESTS[command.questId];
      if (!definition) return failure('unknown_id');
      if (definition.giver && !npcInReach(player, definition.giver)) return failure('npc_out_of_reach');
      return turnInQuest(state, command.questId, player) ? success(definition.rewards.items) : failure('quest_not_ready');
    }
    case 'track_quest': {
      const refused = setTracked(state, player, command.questId, command.tracked ?? true);
      return refused ? failure(refused) : success();
    }
    case 'pin_recipe': {
      const refused = pinRecipe(player, command.recipeId, command.pinned, (id) => toolAlreadyOwned(state, id));
      return refused ? failure(refused) : success();
    }
    case 'pin_build': {
      const refused = pinBuild(state, player, command.piece, command.pinned);
      return refused ? failure(refused) : success();
    }

    case 'toggle_lantern': {
      if (!hasAttachment(state, 'lantern_mast')) {
        const missing = emptyMissing();
        missing.attachments.push('lantern_mast');
        return failure('missing_requirements', missing);
      }
      canoe.lanternLit = !canoe.lanternLit;
      emit(state, { type: 'lantern_toggled', lit: canoe.lanternLit });
      return success();
    }
    case 'fish': {
      if (command.action !== 'start') {
        if (player.fishing) rodInput(state, player, player.fishing, command.action);
        return success();
      }
      if (!hasAttachment(state, 'fishing_rig')) {
        const missing = emptyMissing();
        missing.attachments.push('fishing_rig');
        return failure('missing_requirements', missing);
      }
      if (player.mode !== 'canoe') return failure('not_aboard');
      if (canoe.beached) return failure('nothing_in_reach');
      player.fishing ??= readyRod(null);
      return success();
    }
    case 'take_paddle':
      return takePaddle(state, player) ? success() : failure('nothing_in_reach');
    case 'select_tool':
      if (command.toolId !== null && !hasTool(state, command.toolId)) return failure('tool_not_owned');
      player.selectedTool = command.toolId;
      return success();
    case 'assign_quick':
      return assignQuick(state, player, command);
    case 'move_quick':
      return moveQuick(state, player, command);
    case 'move_tool':
      return moveTool(state, player, command.toolId, command.slot) ? success() : failure(hasTool(state, command.toolId) ? 'invalid_amount' : 'tool_not_owned');
    case 'set_sail': {
      if (!hasAttachment(state, 'mast_sail')) {
        const missing = emptyMissing();
        missing.attachments.push('mast_sail');
        return failure('missing_requirements', missing);
      }
      if (player.mode !== 'canoe') return failure('not_aboard');
      if (canoe.sailRaised !== command.raised) {
        canoe.sailRaised = command.raised;
        emit(state, { type: 'sail_changed', raised: command.raised });
      }
      return success();
    }

    case 'claim_rewards': {
      if (state.pendingRewards.length === 0) return failure('nothing_to_claim');
      const before = state.pendingRewards.reduce((sum, stack) => sum + stack.count, 0);
      const pending = state.pendingRewards;
      state.pendingRewards = grantItems(state, player, pending);
      const after = state.pendingRewards.reduce((sum, stack) => sum + stack.count, 0);
      if (after === before) return failure('inventory_full');
      updateQuests(state, player);
      return success();
    }
    case 'set_difficulty':
      if (!(command.difficulty in TUNING.difficultyDrainScale)) return failure('unknown_id');
      state.difficulty = command.difficulty;
      return success();
  }
}
