/**
 * The small, unnamed island (c-i3) at the foot of Kettle Lake. It is not a camp.
 * First Fire, the first named place and the first jar, is across the water.
 * The positions here are also the final composition in First Light.
 */
import { PUT_IN } from '../data/putin.ts';
import { TUNING } from '../data/tuning.ts';
import { ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import { stepOnFoot } from './foot.ts';
import { distanceToHull } from './interact.ts';
import { shorePath } from './shorepath.ts';
import type { ShorePoint } from './shorepath.ts';
import type { GameState, PlayerState, StepInput } from './types.ts';
import { bearingBetween, bearingDifference, groundHeight, islandLanding, regionAt } from './world.ts';

export { PUT_IN } from '../data/putin.ts';
const camp = ISLANDS_BY_ID.home_knoll;
export const FIRST_LEAN_TO = spotPosition(camp, camp.landmarks.find((item) => item.kind === 'lean_to')!.spot);

export function canoeAtPutIn(state: GameState): boolean {
  const { canoe } = state;
  return canoe.beached && canoe.portagedBy.length === 0 && state.statistics.distancePaddled === 0
    && canoe.position.x === PUT_IN.canoe.x && canoe.position.z === PUT_IN.canoe.z;
}

/** Push the bow out from the rocks, aimed at the beach. A straight first paddle makes the crossing. */
export function faceFirstLanding(state: GameState): void {
  const { position } = state.canoe;
  const { shore } = islandLanding('home_knoll');
  state.canoe.heading = bearingBetween(position.x, position.z, shore.x, shore.z);
}

/** When the crew forms before launch, each member starts with room for their feet. */
export function standOnFirstIsland(player: PlayerState): void {
  const { edge } = PUT_IN;
  const x = edge.x + [0, 1.19, -1.12, 1.96][player.id]!;
  const z = edge.z + [0, -0.5, -1.28, -0.93][player.id]!;
  const { approach } = islandLanding('home_knoll');
  player.mode = 'foot';
  player.seat = null;
  player.position = { x, y: groundHeight(x, z), z };
  player.heading = bearingBetween(x, z, approach.x, approach.z);
  player.islandId = null;
  player.regionId = regionAt(x, z).id;
}

/** Only new journeys use this start. Loading a slot never changes where it left the crew. */
export function startAtPutIn(state: GameState): void {
  const { x, z, heading } = PUT_IN.canoe;
  const { canoe } = state;
  canoe.position = { x, y: 0.157, z };
  canoe.heading = heading;
  canoe.pitch = PUT_IN.canoe.pitch;
  canoe.beached = true;
  canoe.lastBeached = { x, z, heading, islandId: null };
  state.time = PUT_IN.hour * TUNING.time.hourSeconds;
  state.discoveredIslands = [];
  for (const player of state.players) standOnFirstIsland(player);
}

export type ShorePhase = 'inspect' | 'stroll' | 'walk' | 'kneel' | 'ready' | 'bail' | 'rise' | 'sight' | 'look' | 'board';
export interface ShoreView {
  phase: ShorePhase;
  /** Seconds in this phase, from fixed steps only. */
  seconds: number;
  /** Kneeling and pouring at the hull, each 0 to 1. */
  kneel: number;
  stroke: number;
}

const SECONDS_PER_SCOOP = 0.95;
const SCOOPS = 3;
const ease = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
const face = (player: PlayerState, target: { x: number; z: number }): number =>
  bearingBetween(player.position.x, player.position.z, target.x, target.z);

/**
 * One host's opening gesture. Like the dragged camera, the gesture is local and transient.
 * Its effects (where the player walked, water removed, energy used, quest progress) are regular
 * simulation state. Thus a save or a guest can never resume a half-finished camera move.
 */
export class PutInSequence implements ShoreView {
  phase: ShorePhase;
  seconds = 0;
  private turnFrom = 0;
  private water = 0;
  private queued = false;
  private path: ShorePoint[] = [];

  constructor(state: GameState) {
    this.phase = state.canoe.waterLevel > 0 ? 'inspect' : 'sight';
  }

  get kneel(): number {
    if (this.phase === 'kneel') return ease((this.seconds - 0.16) / 0.59);
    if (this.phase === 'rise') return 1 - ease((this.seconds - 0.08) / 0.7);
    return this.phase === 'ready' || this.phase === 'bail' ? 1 : 0;
  }

  get stroke(): number {
    return this.phase === 'bail' ? (this.seconds / SECONDS_PER_SCOOP) % 1 : 0;
  }

  /** A different launch (including a guest paddling off) always restores the normal rules. */
  available(state: GameState, player: PlayerState): boolean {
    return canoeAtPutIn(state) && state.canoe.heading === PUT_IN.canoe.heading
      && player.mode === 'foot' && player.connected && !player.asleep && !player.dialogue
      && state.players.every((p) => p.mode !== 'canoe')
      && distanceToHull(state, player.position.x, player.position.z) <= (state.canoe.waterLevel > 0 ? 7.4 : TUNING.canoe.boardRange);
  }

  private enter(phase: ShorePhase, player: PlayerState): void {
    this.phase = phase;
    this.seconds = 0;
    this.turnFrom = player.heading;
  }

  /** A tap on an open patch of stone, distinct from inspecting the canoe. */
  walkTo(state: GameState, player: PlayerState, point: ShorePoint): boolean {
    if (this.phase !== 'inspect' && this.phase !== 'stroll') return false;
    if (groundHeight(point.x, point.z) < 0.08) return false;
    const steps = shorePath(state, player.position, point);
    if (!steps.length) return false;
    this.path = steps;
    this.enter('stroll', player);
    return true;
  }

  /** A press to inspect, a press to bail, a press to sight the lean-to. A second look gives way to boarding. */
  press(state: GameState, player: PlayerState, bail: boolean): void {
    switch (this.phase) {
      case 'inspect':
      case 'stroll':
        this.path = shorePath(state, player.position, PUT_IN.knee);
        if (!this.path.length) {
          this.enter('inspect', player);
          return;
        }
        this.queued = bail;
        this.enter('walk', player);
        break;
      case 'walk':
        if (bail) this.queued = true;
        else this.enter('inspect', player);
        break;
      case 'kneel':
        this.queued = true;
        break;
      case 'ready':
        if (player.energy >= TUNING.survival.minimumEnergyToExert) {
          this.water = state.canoe.waterLevel;
          this.enter('bail', player);
        }
        break;
      case 'sight':
        this.enter('look', player);
        break;
    }
  }

  /** Return true while the gesture occupies the player's hands and feet. */
  step(state: GameState, player: PlayerState, input: StepInput, dt: number): boolean {
    const canoe = state.canoe;
    if (player.bailing) {
      player.bailing = false;
      if (!state.players.some((member) => member.bailing)) canoe.bailing = false;
    }
    if (!this.available(state, player)) {
      if (this.phase !== 'board') this.enter(canoe.waterLevel > 0 ? 'inspect' : 'board', player);
      return false;
    }
    if (this.phase === 'inspect' || this.phase === 'board' || this.phase === 'sight') return false;
    if (input.jump || input.moveX || input.moveY) {
      this.enter(canoe.waterLevel > 0 ? 'inspect' : 'board', player);
      return false;
    }
    this.seconds += dt;
    const t = this.seconds;
    player.running = false;
    player.exerting = false;
    if (this.phase === 'walk' || this.phase === 'stroll') {
      // Walk through the actual collision and slope tests. Steering or jumping cancels at any moment.
      const { x, z } = player.position;
      const next = this.path[0];
      const distance = Math.hypot(x - next.x, z - next.z);
      if (this.path.length > 1 && distance < 0.10) {
        this.path.shift();
      } else if (distance < 0.055 && !player.leap) {
        delete player.gait;
        this.enter(this.phase === 'walk' ? 'kneel' : 'inspect', player);
      } else if (t > 9) {
        // If a camp piece blocks the route the player can position themselves and try again.
        this.enter('inspect', player);
      } else {
        const speed = Math.min(2.27, distance * 6) / TUNING.foot.walkSpeed;
        stepOnFoot(state, player, { ...input, moveY: speed, run: false, cameraYaw: face(player, next) }, dt);
      }
      return true;
    }
    if (this.phase === 'kneel') {
      player.heading = this.turnFrom + bearingDifference(PUT_IN.canoe.heading + Math.PI / 2, this.turnFrom) * ease(t / 0.43);
      if (t >= 0.75) {
        this.enter('ready', player);
        if (this.queued) this.press(state, player, true);
      }
    } else if (this.phase === 'bail') {
      player.exerting = player.bailing = canoe.bailing = true;
      const cycle = t / SECONDS_PER_SCOOP;
      const taken = Math.floor(cycle) + ease((this.stroke - 0.37) / 0.45);
      // Subtract whole scoops before dividing, so the second of three
      // scoops reaches exactly 10, even on a frame held there.
      canoe.waterLevel = this.water * Math.max(0, SCOOPS - taken) / SCOOPS;
      if (cycle >= SCOOPS - 1e-8) {
        canoe.waterLevel = 0;
        player.exerting = player.bailing = canoe.bailing = false;
        this.enter('rise', player);
      }
    } else if (this.phase === 'rise' || this.phase === 'look') {
      const share = this.phase === 'rise' ? ease((t - 0.44) / 0.81) : ease(t / 0.49);
      player.heading = this.turnFrom + bearingDifference(face(player, FIRST_LEAN_TO), this.turnFrom) * share;
      if (this.phase === 'rise' && t >= 1.25) this.enter('sight', player);
    }
    return true;
  }
}
