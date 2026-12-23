import { GATE_START } from '../../data/gate.ts';
import { NPCS, QUESTS } from '../../data/index.ts';
import type { IslandId, QuestId } from '../../data/index.ts';
import type { QuestView } from '../../sim/index.ts';
import { placeLanding } from '../../sim/country.ts';

// For crafting steps with no fixed destination, keep the story's suggested
// supply stop in view. No location is required to craft there.
const route: Partial<Record<QuestId, IslandId>> = {
  bail_out: 'home_knoll', first_haul: 'home_knoll', stop_the_leak: 'birch_islet',
  something_to_eat: 'birch_islet', a_proper_edge: 'cabin_roofs', ribs_and_rails: 'the_boathouse',
  steady_now: 'steeple_rock', the_bellkeeper: 'steeple_rock', catch_the_wind: 'steeple_rock',
  voices: 'scrapyard_bar', through_the_narrows: 'fire_tower_ridge', the_beacon: 'whistle_rock',
};

function destination(quest: QuestView): IslandId | undefined {
  const definition = QUESTS[quest.questId];
  if (quest.kind === 'main') {
    if (quest.questId === 'the_beacon' && quest.objectives[2].done) return 'the_beacon';
    return route[quest.questId];
  }
  if (!quest.tracked) return;
  if (quest.giver && (quest.status === 'ready' || definition.objectives.some(o => o.type === 'deliver'))) {
    return NPCS[quest.giver].islandId;
  }
  // A keepsake stays at its landing after the landing step is ticked.
  const landing = definition.objectives.find(o => o.type === 'land');
  if (landing) return landing.islandId;
  if (quest.questId === 'dads_envelope') {
    const next = definition.objectives[quest.objectives.findIndex(o => !o.done)];
    if (next?.type !== 'have_item') return;
    const spot = Object.values(QUESTS).find(q => q.id.startsWith('dads_spot_')
      && q.objectives.some(o => o.type === 'have_item' && o.itemId === next.itemId));
    return spot?.objectives.find(o => o.type === 'land')?.islandId;
  }
  return undefined;
}

export function searchAreas(quests: QuestView[]) {
  return quests.flatMap(quest => {
    const island = destination(quest);
    if (!island) return [];
    // Show the carry first. The hatchet is on the far side of the dam.
    const { x, z } = quest.questId === 'a_proper_edge' && !quest.objectives[0].done
      ? GATE_START : placeLanding(island).shore;
    // Snap to broad grid cells so the centre does not identify a landing.
    return [{ id: quest.questId, main: quest.kind === 'main', label: quest.name,
      x: Math.round(x / 150) * 150, z: Math.round(z / 150) * 150 }];
  }).sort((a, b) => Number(b.main) - Number(a.main));
}
