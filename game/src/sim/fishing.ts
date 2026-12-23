import { NODES_BY_ID } from '../data/nodes.ts';
import { TUNING } from '../data/tuning.ts';
import { completeHarvest, findInteractable } from './interact.ts';
import { addToStacks, cargoSlots, emit, hasAttachment } from './inventory.ts';
import { bonus } from './perks.ts';
import { nextRandom, seedToRandomState } from './random.ts';
import type { GameState, PlayerState } from './types.ts';

export type RodAction = 'start' | 'press' | 'release' | 'leave';
type Phase = 'ready' | 'power' | 'cast' | 'wait' | 'bite' | 'fight' | 'caught' | 'missed' | 'snapped' | 'full' | 'gone';
export interface Fishing {
  bank: string | null;
  phase: Phase;
  elapsed: number;
  power: number;
  wait: number;
  distance: number;
  tension: number;
  held: boolean;
  species: string;
  weight: number;
}
export const FLIGHT = .62;
export const HOOK_WINDOW = 1.65;
export const SWEET = [.58, .82] as const;
export const onTarget = (f: Fishing) => f.power >= SWEET[0] && f.power <= SWEET[1];
export const castMetres = (power: number) => 4 + 8 * power;
export const pulling = (f: Fishing) => f.phase === 'fight' && (f.elapsed % (3.3 + .2 * f.weight)) > 1.95;

export function readyRod(bank: string | null): Fishing {
  return { bank, phase: 'ready', elapsed: 0, power: 0, wait: 0, distance: 0, tension: 0, held: false, species: '', weight: 0 };
}

function enter(f: Fishing, phase: Phase): void {
  f.phase = phase;
  f.elapsed = 0;
}

export function rodInput(state: GameState, player: PlayerState, f: Fishing, action: RodAction): void {
  if (action === 'leave') {
    delete player.fishing;
  } else if (action === 'release') {
    f.held = false;
    if (f.phase !== 'power') return;
    // Casts have their own sequence so fishing never rerolls weather or the next chest.
    const rollForCast = { randomState: seedToRandomState(state.seed ^ state.tick ^ (player.id << 24)) };
    f.distance = castMetres(f.power);
    f.wait = ((onTarget(f) ? 2.4 : 4.8) + 1.6 * nextRandom(rollForCast)) / (1 + bonus(state, 'dads_spot_1'));
    const roll = nextRandom(rollForCast);
    const big = roll > (onTarget(f) ? .68 : .9);
    f.species = big ? 'Northern pike' : roll > .38 ? 'Brook trout' : 'Yellow perch';
    f.weight = Math.round(10 * (big ? 2 + 2.5 * nextRandom(rollForCast) : .35 + nextRandom(rollForCast))) / 10;
    enter(f, 'cast');
  } else if (action === 'press') {
    switch (f.phase) {
      case 'ready':
        enter(f, 'power');
        break;
      case 'wait':
        enter(f, 'missed');
        break;
      case 'bite':
        enter(f, 'fight');
        f.tension = .16;
        f.held = true;
        break;
      case 'fight':
        f.held = true;
        break;
      case 'caught':
        if (f.bank) { delete player.fishing; break; }
        player.fishing = readyRod(null);
        break;
      case 'gone': case 'full':
        delete player.fishing;
        break;
      case 'snapped': case 'missed':
        player.fishing = readyRod(f.bank);
        break;
    }
  }
}

// Only this transition spends the bank's harvest or puts anything in cargo.
function land(state: GameState, player: PlayerState, f: Fishing): void {
  if (f.bank) {
    const target = findInteractable(state, player);
    const node = NODES_BY_ID[f.bank];
    if (target?.kind !== 'node' || target.nodeId !== f.bank || !target.available || target.actionIndex !== 0
      || (node.actions[0].energyCost > 0 && player.energy < TUNING.survival.minimumEnergyToExert + node.actions[0].energyCost)) return enter(f, 'gone');
    emit(state, { type: 'harvest_started', nodeId: f.bank, actionIndex: 0 }, player);
    completeHarvest(state, player, node, 0);
  } else {
    if (addToStacks(state.canoe.cargo, cargoSlots(state), 'raw_fish', 1)) return enter(f, 'full');
    emit(state, { type: 'item_gained', itemId: 'raw_fish', count: 1, container: 'cargo' }, player);
    emit(state, { type: 'fish_caught' }, player);
  }
  enter(f, 'caught');
}

export function stepRod(state: GameState, player: PlayerState, f: Fishing, dt: number): void {
  if (player.asleep || player.dialogue || (f.bank ? player.mode !== 'foot'
    : player.mode !== 'canoe' || state.canoe.beached || !hasAttachment(state, 'fishing_rig'))) {
    delete player.fishing;
    return;
  }
  f.elapsed += dt;
  switch (f.phase) {
    case 'power':
      f.power = .5 - .5 * Math.cos(f.elapsed * 2.35);
      break;
    case 'cast':
      if (f.elapsed >= FLIGHT) {
        enter(f, 'wait');
        emit(state, { type: 'float_splash' }, player);
      }
      break;
    case 'wait':
      if (f.elapsed >= f.wait) {
        enter(f, 'bite');
        emit(state, { type: 'float_splash' }, player);
      }
      break;
    case 'bite':
      if (f.elapsed >= HOOK_WINDOW) enter(f, 'missed');
      break;
    case 'fight': {
      const surge = pulling(f);
      f.tension = Math.max(0, f.tension + dt * (f.held ? surge ? .73 : .19 : -.65));
      f.distance = Math.max(0, f.distance + dt * (f.held ? surge ? -.38 : -1.85 : surge ? .38 : .08));
      if (f.tension >= 1) enter(f, 'snapped');
      else if (f.distance > castMetres(f.power) + 2 || f.elapsed > 45) enter(f, 'missed');
      else if (!f.distance) land(state, player, f);
      break;
    }
  }
}
