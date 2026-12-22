import { RECIPES } from '../data/recipes.ts';
import type { ItemAmount, QuestId, RecipeId } from '../data/types.ts';
import type { GameState } from './types.ts';

/** Lasting crew rewards. Values are extra slots or a fractional change to the base rate.
 * Completion itself is the receipt, including on trips saved before perks existed. */
const PERKS = {
  odile_windfall:         { value: 2, text: '2 extra cargo slots' },
  odile_something_sweet:  { value: 1, text: 'Double the jam per batch' },
  odile_garden_afloat:    { value: 1, text: 'Double the planter harvest at dawn' },
  wren_bell_rope:         { value: .2, text: '20% more sail power and top speed' },
  tink_hot_work:          { value: 1, text: 'Double the hardware per batch' },
  tink_heavy_lifting:     { value: 4, text: '4 extra cargo slots' },
  ten_bottles:            { value: .5, text: 'Half the energy loss from storms' },
  full_rack:              { value: 1, text: 'Double the food from each smoker batch' },
  every_last_one:         { value: .25, text: 'Lose only a quarter of cargo when capsized' },
  dads_spot_1:            { value: 1, text: 'The fishing rig catches fish twice as fast' },
  dads_spot_2:            { value: 1, text: 'The rain catcher fills twice as fast' },
  dads_spot_3:            { value: 2, text: '2 extra cargo slots' },
  dads_spot_4:            { value: .15, text: '15% faster regular forward strokes' },
  dads_spot_5:            { value: .5, text: 'Half the energy loss from cold nights' },
  dads_envelope:          { value: .25, text: 'Running, bailing and power strokes cost 25% less energy' },
} satisfies Partial<Record<QuestId, { value: number; text: string }>>;

export function perkText(id: QuestId): string {
  return id in PERKS ? PERKS[id as keyof typeof PERKS].text : '';
}

// Milestones replace the previous rate. Reading the crew's progress also
// honours a saved journey that passed a milestone before this feature.
const JAR_REWARDS = [
  { jars: 9, rate: .15 },
  { jars: 18, rate: .30 },
  { jars: 27, rate: PERKS.ten_bottles.value },
] as const;

function jarRate(progress: number): number {
  let rate = 0;
  for (const reward of JAR_REWARDS) if (progress >= reward.jars) rate = reward.rate;
  return rate;
}

export function jarMilestone(progress: number): string | null {
  const reward = JAR_REWARDS.find(r => r.jars === progress);
  return reward ? `${progress} jars · Storms drain ${reward.rate * 100}% less energy` : null;
}

export function questPerk(state: GameState, id: QuestId): string {
  const quest = state.quests[id];
  if (id !== 'ten_bottles' || quest.status === 'completed') return perkText(id);
  const count = quest.progress[0];
  const next = JAR_REWARDS.find(r => r.jars > count);
  const current = jarRate(count);
  return next ? (current ? `Storms drain ${current * 100}% less energy. ` : '') +
    `At ${next.jars} jars, storms drain ${next.rate * 100}% less energy.` : perkText(id);
}

export function bonus(state: GameState, id: keyof typeof PERKS): number {
  const quest = state.quests[id];
  if (quest.status === 'completed') return PERKS[id].value;
  return id === 'ten_bottles' ? jarRate(quest.progress[0]) : 0;
}

/** One batch. Fit checks, previews and the exchange must agree, including craft-all. */
export function recipeYield(state: GameState, id: RecipeId): ItemAmount {
  const { output, station } = RECIPES[id];
  const extra = station === 'smoker' ? bonus(state, 'full_rack')
    : id === 'jam' ? bonus(state, 'odile_something_sweet')
    : id === 'hardware' ? bonus(state, 'tink_hot_work') : 0;
  return extra ? { itemId: output.itemId, count: output.count * (1 + extra) } : output;
}
