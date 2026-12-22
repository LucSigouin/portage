import { ISLANDS_BY_ID, NODE_IDS, NODES_BY_ID } from '../data/index.ts';
import { atCanoe, bearingBetween, playerOf, selectBuildOptions, selectInteractable } from '../sim/index.ts';
import type { Command, GameState, PlayerId } from '../sim/index.ts';

export type Job = 'patch' | 'radio' | 'sight' | 'winch';
export type WorkAction =
  | { type: 'work'; move: 'back' | 'next' | 'apply' | 'cancel' }
  | { type: 'work'; move: 'set'; value: number };

/** Only the player working the instrument sees this. The original command is
 * submitted once, on completion, so a guest still asks the host for a build. */
export interface FieldWork {
  kind: Job;
  command: Command;
  target: number;
  value: number;
  ready: boolean;
  name: string;
}

export function prepareBuild(game: GameState, player: PlayerId, kind: 'patch' | 'radio'): FieldWork | null {
  const options = selectBuildOptions(game, player);
  if (kind === 'patch') {
    if (options.hull?.tier !== 1 || !options.hull.buildable) return null;
    return { kind, name: 'Stop the leak', value: 0, target: 3, ready: false, command: { type: 'upgrade_hull' } };
  }
  if (!options.attachments.some((a) => a.attachmentId === 'radio' && a.buildable)) return null;
  // The same frequency for all seats, and the same after backing out.
  return {
    kind,
    name: 'Three clicks',
    value: 8,
    target: 54 + Math.abs(game.seed % 15) * 2,
    ready: false,
    command: { type: 'build_attachment', attachmentId: 'radio' },
  };
}

export function prepareHarvest(game: GameState, player: PlayerId): FieldWork | null {
  const node = selectInteractable(game, player);
  if (node?.kind !== 'node' || !node.available || node.actionIndex < 0) return null;
  const site = NODES_BY_ID[node.nodeId];
  // Wild gathering spots have no fixed landmark or instrument.
  if (!site) return null;
  const command: Command = { type: 'scavenge', expectedNode: node.nodeId };
  if (node.nodeId === NODE_IDS.lookout) {
    const from = site.position,
      to = ISLANDS_BY_ID.the_beacon.center;
    const target = (Math.round((bearingBetween(from.x, from.z, to.x, to.z) * 180) / Math.PI) + 360) % 360;
    return { kind: 'sight', name: 'Sighting table', value: 45, target, ready: false, command };
  }
  if (site.typeId === 'wreck_buoy') return { kind: 'winch', name: site.name, value: 0, target: 6, ready: false, command };
  return null;
}

export function stillInReach(work: FieldWork, game: GameState, player: PlayerId): boolean {
  if (work.command.type !== 'scavenge') {
    if (!game.canoe.beached || !atCanoe(game, playerOf(game, player))) return false;
    return work.kind === 'patch' ? game.canoe.hullTier === 0 : !game.canoe.attachments.includes('radio');
  }
  const target = selectInteractable(game, player);
  return (
    target?.kind === 'node' && target.available && target.actionIndex >= 0 && target.nodeId === work.command.expectedNode
  );
}

/** A compass wraps, the tuning scale has hard stops, and the winch ratchet
 * holds between pulls. A patch can only be laid on the next open seam. */
export function adjustWork(work: FieldWork, action: WorkAction): void {
  if (action.move === 'cancel' || action.move === 'apply') return;
  const step = action.move === 'back' ? -1 : 1;
  const set = action.move === 'set' ? Math.round(action.value) : null;
  if (set !== null && !Number.isFinite(set)) return;
  if (work.kind === 'radio') {
    work.value = Math.max(0, Math.min(100, set ?? work.value + step * 2));
    work.ready = Math.abs(work.value - work.target) <= 2;
  } else if (work.kind === 'sight') {
    work.value = (((set ?? work.value + step * 5) % 360) + 360) % 360;
    const difference = Math.abs(work.value - work.target);
    work.ready = Math.min(difference, 360 - difference) <= 3;
  } else if (action.move === 'next' && !work.ready) {
    work.ready = ++work.value === work.target;
  }
}

export function workKey(kind: Job, code: string, repeat: boolean): WorkAction | null {
  if (code === 'Escape') return { type: 'work', move: 'cancel' };
  const dial = kind === 'radio' || kind === 'sight';
  if (dial && ['ArrowLeft', 'KeyA', 'ArrowDown'].includes(code)) return { type: 'work', move: 'back' };
  if (dial && ['ArrowRight', 'KeyD', 'ArrowUp'].includes(code)) return { type: 'work', move: 'next' };
  if (code === 'Space' && !dial && !repeat) return { type: 'work', move: 'next' };
  if (code === 'Enter' && !repeat) return { type: 'work', move: 'apply' };
  return null;
}
