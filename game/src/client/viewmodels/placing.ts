/**
 * Setting a camp thing down, as the player sees it (`sim/placed.ts` holds the rules).
 *
 * - "Set down" on a carried camp thing in the inventory starts placing: a ghost of it stands `GHOST_AHEAD` metres in
 *   front of the player and walks with them. R turns it an eighth of a turn, the interact key or Enter sets it down
 *   (`place_thing`), Esc puts it away again. The slip says what the key does, or why it would be refused, every frame
 *   (`placeRefusal`, the same check the rules make).
 * - By a thing set down, the portage key takes it up again (`pick_up_thing`), when the canoe is not what it would lift.
 */
import { ITEMS, PLACEABLES, isPlaceable } from '../../data/index.ts';
import type { PlaceableId } from '../../data/index.ts';
import type { Settings } from '../../settings/index.ts';
import { placeRefusal, playerOf, thingsInReach } from '../../sim/index.ts';
import type { Command, FailureReason, GameState, PlayerId, PlayerState } from '../../sim/index.ts';
import { failureText, primaryKey } from './format.ts';
import type { PromptModel } from './types.ts';

/** Metres from the player's feet to the ghost's middle. */
export const GHOST_AHEAD = 2.2;
/** One press of the turn key: an eighth of a turn. */
export const TURN_STEP = Math.PI / 4;
/** The key that turns the ghost. Fixed, as Esc is: R is the bail key, and nobody bails ashore. */
export const TURN_KEY = 'KeyR';

/** What the player is setting down, and how it is turned. Kept by the session while placing. */
export interface Placing {
  kind: PlaceableId;
  turn: number;
}

/** The ghost of a camp thing being placed: where it would stand, and why it may not (null when it may). */
export interface PlacingGhost {
  kind: PlaceableId;
  x: number;
  z: number;
  turn: number;
  refusal: FailureReason | null;
}

/** Where the ghost stands for a player: `GHOST_AHEAD` in front of them, the way they face. */
export function ghostSpot(player: PlayerState): { x: number; z: number } {
  return {
    x: player.position.x + Math.sin(player.heading) * GHOST_AHEAD,
    z: player.position.z - Math.cos(player.heading) * GHOST_AHEAD,
  };
}

/** True while this player may go on placing: on foot, with one of the kind still carried by the crew. */
export function canPlace(state: GameState, playerId: PlayerId, kind: PlaceableId): boolean {
  return playerOf(state, playerId).mode === 'foot' && (state.keyItems[kind] ?? 0) > 0;
}

/** The ghost for a frame. Its front faces where the player faces, turned on by the player's own turns. */
export function placingGhost(state: GameState, playerId: PlayerId, placing: Placing): PlacingGhost {
  const player = playerOf(state, playerId);
  const { x, z } = ghostSpot(player);
  const turn = player.heading + placing.turn;
  return { kind: placing.kind, x, z, turn, refusal: placeRefusal(state, player, placing.kind, x, z, turn) };
}

/** The command that sets the ghost down where it stands. */
export function placeCommand(ghost: PlacingGhost): Command {
  return { type: 'place_thing', itemId: ghost.kind, x: ghost.x, z: ghost.z, turn: ghost.turn };
}

/** The slip while placing: the key that sets it down, or why it would be refused here; the turn key beside it. */
export function placingPrompt(ghost: PlacingGhost, settings: Settings): PromptModel {
  const name = PLACEABLES[ghost.kind].name.toLowerCase();
  const also = { text: 'Turn', keyLabel: 'R' };
  if (ghost.refusal) return { text: `${failureText(ghost.refusal, null)} (Esc: put it away)`, keyLabel: '', mode: 'blocked', also };
  return { text: `Set down the ${name} (Esc: put it away)`, keyLabel: primaryKey(settings.controls.keyBindings, 'interact'), mode: 'press', also };
}

/** What the portage key does by a camp thing set down: take it up. Null when none is in reach, or the player is not on foot. */
export function takeUpCommand(state: GameState, playerId: PlayerId): Command | null {
  const player = playerOf(state, playerId);
  if (player.mode !== 'foot') return null;
  const thing = thingsInReach(state, player)[0];
  return thing ? { type: 'pick_up_thing', placedId: thing.id } : null;
}

/** The words for taking a thing up, on the slip beside the interact key. */
export function takeUpPrompt(state: GameState, settings: Settings, playerId: PlayerId): { text: string; keyLabel: string } | null {
  const command = takeUpCommand(state, playerId);
  if (command?.type !== 'pick_up_thing') return null;
  const thing = (state.placed ?? []).find((entry) => entry.id === command.placedId);
  if (!thing) return null;
  return { text: `Take up the ${PLACEABLES[thing.kind].name.toLowerCase()}`, keyLabel: primaryKey(settings.controls.keyBindings, 'portage') };
}

/** A key item that may be set down: the inventory menu's "Set down" button goes on it. */
export const settable = (itemId: string): itemId is PlaceableId => isPlaceable(itemId) && ITEMS[itemId] !== undefined;
