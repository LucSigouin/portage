import { ATTACHMENTS, HULL_TIERS, NPCS, QUESTS, STOCK_FOOD_IDS, TUNING } from '../../data/index.ts';
import type { AttachmentId, ItemId, RecipeId } from '../../data/index.ts';
import type { InputAction, KeyBindings } from '../../settings/index.ts';
import { atCanoe, bearingBetween, bearingDifference, canoeAtPutIn, islandLanding, playerOf, PUT_IN, terrainHeight } from '../../sim/index.ts';
import type { GameState, PlayerId, QuestView } from '../../sim/index.ts';
import { gateTrailDistance } from '../../sim/lakes.ts';
import { GATE_END, beforeGate } from '../../data/gate.ts';
import { HANDLE_WOOD } from '../../data/recipes.ts';
import { countAccessible, countInStacks, itemsShort } from '../../sim/inventory.ts';
import { SLEEP_FROM_TEXT, primaryKey } from './format.ts';
import { buildPinToggle, pinnedRecipesFor, recipePinToggle } from './pins.ts';
import { HULL_UPGRADES } from './upgrades.ts';
import type { ButtonModel } from './types.ts';

interface Step {
  tip: string;
  recipe?: RecipeId;
  build?: AttachmentId | 'hull';
  panel?: 'inventory' | 'map' | 'crafting' | 'canoe_builder';
}

// The map marker can be off screen. Steer relative to the bow, even when the camera
// faces backwards. Only guide the open-water leg from the original launch.
function firstCrossingTip(state: GameState, key: (action: InputAction) => string): string {
  const { position, heading, lastBeached, beached } = state.canoe;
  if (!beached && lastBeached.x === PUT_IN.canoe.x && lastBeached.z === PUT_IN.canoe.z) {
    const { shore } = islandLanding('home_knoll');
    const distance = Math.hypot(shore.x - position.x, shore.z - position.z);
    const turn = bearingDifference(bearingBetween(position.x, position.z, shore.x, shore.z), heading);
    if (distance < 15) return 'Ease up on the paddle. Bring the bow onto the beach.';
    if (Math.abs(turn) > 0.36 && distance < 185) {
      const side = turn > 0 ? 'right' + key('steerStarboard') : 'left' + key('steerPort');
      return 'Steer ' + side + ' toward the beach below the lean-to.';
    }
    if (distance < 55) return 'Keep the bow pointed at the beach below the lean-to.';
  }
  return 'Paddle' + key('paddle') + ' toward the lean-to. Steer' + key('steerPort') + ' left or' + key('steerStarboard') + ' right.';
}

/** The same next action on the field notes and in the log. Quest ticks are
 * shared and permanent, but a missing ingredient means what this player can use now. */
export function nextStep(state: GameState, playerId: PlayerId, quest: QuestView, keys: KeyBindings): Step | null {
  const player = playerOf(state, playerId);
  const done = (index: number) => quest.objectives[index].done;
  const have = (id: ItemId) => countAccessible(state, player, id);
  const key = (action: InputAction) => keys[action].length ? ' (' + primaryKey(keys, action) + ')' : '';
  const use = key('interact');
  const craft = key('craft');
  const boat = key('canoeBuilder');
  const map = key('map');
  const inventory = key('inventory');
  const fit = (build: Step['build'], name: string): Step => ({
    tip: !state.canoe.beached ? 'Beach the canoe before fitting ' + name + '.'
      : !atCanoe(state, player) ? 'Walk back to the canoe to fit ' + name + '.'
      : 'Open the builder' + boat + ' and fit ' + name + '.',
    build,
  });
  if (quest.status === 'ready' && quest.giver) return { tip: 'Return to ' + NPCS[quest.giver].name + ' to collect your reward.', panel: 'map' };
  if (quest.status !== 'active') return null;
  if (quest.kind === 'side') {
    const first = quest.objectives.findIndex(objective => !objective.done);
    const objective = QUESTS[quest.questId].objectives[first];
    return objective?.type === 'attachment'
      ? fit(objective.attachmentId, 'the ' + ATTACHMENTS[objective.attachmentId].name.toLowerCase()) : null;
  }
  const onTrip = player.mode !== 'foot' || !player.islandId;
  const carryingAtGate = player.mode === 'portage' && gateTrailDistance(player.position.x, player.position.z) < 12;
  if (onTrip && (carryingAtGate || beforeGate(state.canoe.position))
    && (quest.questId === 'stop_the_leak' || quest.questId === 'something_to_eat')) {
    return { tip: 'Portage at The Gate. Carry around the beaver dam on the trail between the yellow signs.', panel: 'map' };
  }
  switch (quest.questId) {
    case 'bail_out':
      if (player.mode === 'foot' && canoeAtPutIn(state)) {
        return { tip: done(0) ? 'Look across the bay, then board' + use + '.' : 'Inspect Dad’s canoe' + use + ' and bail on shore.', panel: 'map' };
      }
      if (!done(0)) return { tip: player.mode === 'canoe' ? 'Hold Bail' + key('bail') + ' to reach ' + TUNING.canoe.firstBailLevel + '% water.' : 'Board the canoe' + use + ' to bail.', panel: 'map' };
      if (state.canoe.beached && !canoeAtPutIn(state) && state.canoe.lastBeached.islandId === 'home_knoll') {
        return { tip: 'Step ashore' + use + ' and look for a jar near the fire.', panel: 'map' };
      }
      return { tip: firstCrossingTip(state, key), panel: 'map' };
    case 'first_haul': {
      const wood = HANDLE_WOOD.some(id => have(id) > 0);
      const recipe = done(2) ? undefined : 'stone_knife';
      if (!done(0) && player.islandId === 'home_knoll' && !state.bottlesFound.includes('bottle_01')) {
        return { tip: 'Read the jar by the fire' + use + '. Pin the knife in the log' + key('questLog') + '.', recipe };
      }
      if (!done(2) && wood && have('fiber') >= 2 && have('stone') >= 2) {
        return { tip: 'Open Crafting' + craft + ' to make the knife now. Save the rest for camp.', recipe, panel: 'crafting' };
      }
      if (!done(0)) return { tip: 'Gather driftwood' + use + ' by the water. Save two pieces for pitch.', recipe };
      if (!done(1)) return { tip: 'Pull cattails' + use + ' for fiber. The knife takes two. Save the rest for rope.', recipe };
      if (have('stone') < 2 && !done(2)) return { tip: 'Break a stone outcrop' + use + '. The knife needs two stones.', recipe };
      if (!wood || have('fiber') < 2) return { tip: 'Keep any piece of wood and 2 fiber for the grip.', recipe };
      return { tip: 'Open Crafting' + craft + ' and make the knife by hand.', recipe, panel: 'crafting' };
    }
    case 'stop_the_leak': {
      if (!done(1)) return { tip: 'Peel bark' + use + ' from white birches. Your new knife works from the belt.', build: 'hull' };
      const pitch = have('pitch');
      const batches = Math.max(done(3) ? 0 : 2 - pitch, 2 - quest.objectives[2].progress);
      if (batches > 0 || !done(0)) {
        if (have('spruce_gum') < batches * 2 || !done(0)) return {
          tip: player.selectedTool === 'hatchet' ? 'Put the hatchet away to scrape gum.' : 'Scrape gum' + use + ' from dark spruce trunks.', recipe: 'pitch',
        };
        if (have('driftwood') < batches) return { tip: 'Gather one driftwood per batch of pitch.', recipe: 'pitch' };
        return { tip: 'Use a campfire' + use + ' to cook ' + (batches === 1 ? 'one more batch of pitch.' : 'two batches of pitch.'), recipe: 'pitch' };
      }
      if (have('birch_bark') >= 3 && !done(3)) {
        if (state.canoe.beached && atCanoe(state, player)) return {
          tip: 'Open the builder' + boat + '. Choose Patched canoe and press all three patches into place.', build: 'hull', panel: 'canoe_builder',
        };
        return fit('hull', 'the patch');
      }
      return { tip: 'Peel white birches' + use + '. The knife works from your belt.', build: 'hull' };
    }
    case 'something_to_eat':
      if (!done(0)) return { tip: 'Pull cattails' + use + ' for roots as well as fiber.', recipe: 'roast_roots' };
      if (!done(1)) return have('dirty_water')
        ? { tip: 'Use a fire' + use + ' and choose Boil water.', recipe: 'clean_water' }
        : { tip: 'At the water’s edge, open Inventory' + inventory + ' and scoop water.', panel: 'inventory' };
      if (!done(2)) return { tip: 'Roast two roots at a fire' + use + ' or cook a fish.', recipe: 'roast_roots' };
      return { tip: 'Sleep' + use + ' at a bed after ' + SLEEP_FROM_TEXT + ' or at ' + TUNING.time.sleepWhenEnergyAtMost + ' energy or less.', panel: 'map' };
    case 'a_proper_edge':
      if (!done(0)) {
        const { x, z } = state.canoe.position;
        if (player.mode === 'portage') return { tip: 'Follow the trail to the far beach. Lower the canoe' + key('portage') + ' in the shallows.', panel: 'map' };
        if (Math.hypot(x - GATE_END.x, z - GATE_END.z) < 16 && terrainHeight(x, z) < 0) {
          return { tip: player.mode === 'canoe' ? 'Paddle away from the beach.' : 'Board the canoe' + use + ' and paddle away from the beach.', panel: 'map' };
        }
        if (player.mode === 'foot' && gateTrailDistance(x, z) < 15) {
          return { tip: 'Lift the canoe' + key('portage') + ' and follow the trail between the yellow signs.', panel: 'map' };
        }
        return { tip: 'Land at the yellow canoe sign. Step out' + use + ' and lift' + key('portage') + '.', panel: 'map' };
      }
      return done(1) ? { tip: 'Lash the head to any wood in Crafting' + craft + '.', recipe: 'hatchet' }
        : { tip: 'Follow the west shore to the old hunt shack. Check the chopping block' + use + '.', panel: 'map' };
    case 'ribs_and_rails':
      if (!done(0)) return { tip: 'Look on the depot shed wall for a pry bar.', panel: 'map' };
      if (!done(1)) return { tip: have('saw_blade') ? 'Fit the blade at a workbench' + use + '.' : 'Pry open the depot tool chest' + use + ' for the blade.', recipe: 'saw' };
      if (!done(2)) return { tip: 'Take scrap, rope and any wood to a bench.', recipe: 'hammer' };
      if (!done(3) && itemsShort(state, player, HULL_TIERS[2].cost).some(i => i.itemId === 'plank')) {
        return { tip: 'Chop spruce with the hatchet. Saw logs into planks at a bench.', build: 'hull' };
      }
      return !done(3) ? fit('hull', 'the ribs') : fit('cargo_rack', 'the cargo rack');
    case 'steady_now':
      return !done(0) ? fit('outrigger_port', 'the port float')
        : !done(1) ? have('fishing_rod') ? fit('fishing_rig', 'the fishing rig')
          : { tip: 'Make a fishing rod first. The rig is two more like it on the rail.', recipe: 'fishing_rod' }
        : { tip: 'Paddle past the bend into open water. Check the route on your map' + map + '.', panel: 'map' };
    case 'the_bellkeeper':
      if (!done(0)) return { tip: 'Look west of the bend for a dock with a bell.', panel: 'map' };
      if (!state.flags.wren_taught_sailcloth) return { tip: 'Talk to Wren' + use + ' and ask about making a sail.', panel: 'map' };
      return { tip: 'Sew two widths at a bench. Look for extra cloth in the storeroom.', recipe: 'sailcloth' };
    case 'catch_the_wind':
      if (!done(0)) return fit('mast_sail', 'the mast and sail');
      return { tip: 'Fit the rudder in the builder' + boat + ' to sail across the wind.', build: 'rudder' };
    case 'voices':
      if (!done(0)) {
        if (player.islandId === 'scrapyard_bar') return { tip: 'Speak to Tink' + use + ' near the forge.', panel: 'map' };
        const sail = player.mode === 'canoe' && state.canoe.attachments.includes('mast_sail') && !state.canoe.sailRaised ? 'Raise the sail' + key('sail') + ' downwind. ' : '';
        return { tip: sail + 'Find Tink up the west shore.', panel: 'map' };
      }
      if (!have('wrench')) return { tip: 'Speak to Tink' + use + ' about the clicks for a spare wrench.', panel: 'map' };
      if (!done(1)) return { tip: 'Strip the light plant' + use + ' for its motor winding.', build: 'radio' };
      if (!done(2)) return { tip: 'Try the generator or crawler tractor for a battery.', build: 'radio' };
      if (!done(3)) return { tip: 'Pry open the office door' + use + ' by the tote road.', build: 'radio' };
      if (!done(4)) return { tip: 'Forge hardware and sheet metal for the long hull' + boat + '.', build: 'hull' };
      if (!done(5)) return fit('firebox', 'the firebox');
      return state.canoe.beached && atCanoe(state, player) ?
        { tip: 'Use the builder' + boat + ' to tune the radio to Tom’s clicks.', build: 'radio', panel:'canoe_builder' } : fit('radio', 'the radio');
    case 'through_the_narrows':
      if (!done(0)) return fit('outrigger_starboard', 'the second float');
      if (!done(1)) return fit('lantern_mast', 'the lantern mast');
      if (!done(2)) return have('sailcloth') < 2
        ? { tip: 'Sew two more widths of sailcloth at a bench for the canopy.', recipe: 'sailcloth' } : fit('canopy', 'the canopy');
      if (done(3)) return { tip: 'Use the tower’s sighting table' + use + ' to line up the cairn.', panel: 'map' };
      return { tip: player.mode === 'canoe' && !state.canoe.lanternLit
        ? 'Light the lantern' + key('lantern') + ' and follow the east shore to the tower.'
        : 'Land below the fire tower on the east shore.', panel: 'map' };
    case 'the_beacon': {
      if (!done(0)) {
        const cargo = state.canoe.cargo;
        const food = STOCK_FOOD_IDS.reduce((sum, id) => sum + countInStacks(cargo, id), 0);
        const water = countInStacks(cargo, 'clean_water');
        const stock = QUESTS.the_beacon.objectives[0];
        if (stock.type !== 'stock') return null;
        const supply = food < stock.stockFood ? 'Stow jam or smoked food' + inventory
          : have('clean_water') > water ? 'Stow clean water' + inventory : 'Scoop water' + inventory + ', boil it and stow it';
        return { tip: supply + '. Cargo holds ' + food + '/' + stock.stockFood + ' kept food and ' + water + '/' + stock.cleanWater + ' clean water.', panel: 'inventory' };
      }
      if (!done(1)) return { tip: 'Follow the radio mark on the map' + map + ' into the fog.', panel: 'map' };
      return { tip: !done(2) ? 'Look for the red canoe. Speak to Tom' + use + '.' : 'Light Dad’s signal fire' + use + ' at the cairn on the top shore.', panel: 'map' };
    }
    default: return null;
  }
}

/** Pins use the existing supply cards and world marks. Nothing is pinned automatically. */
export function stepActions(state: GameState, playerId: PlayerId, step: Step): ButtonModel[] {
  const actions: ButtonModel[] = [];
  const pin = step.recipe ? recipePinToggle(pinnedRecipesFor(state, playerId), step.recipe)
    : step.build ? buildPinToggle(state, step.build) : null;
  if (pin) actions.push(pin.button);
  // A build step can be inspected even when the crew still needs to gather its supplies.
  const upgrade = step.build === 'hull' ? HULL_UPGRADES[state.canoe.hullTier + 1] : step.build;
  const panel = step.panel ?? (upgrade ? 'canoe_builder' : undefined);
  if (panel) {
    const names = { inventory: 'Inventory', map: 'Map', crafting: 'Crafting', canoe_builder: 'Canoe builder' };
    const intent: ButtonModel['intent'] = { type: 'open_panel', panel };
    if (panel === 'canoe_builder' && upgrade) intent.upgrade = { id: upgrade, view: 'on' };
    actions.push({ label: names[panel], intent, enabled: true, note: null });
  }
  return actions;
}
