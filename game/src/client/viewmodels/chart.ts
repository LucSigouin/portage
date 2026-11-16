/**
 * The crew's marks, for the paper map and the minimap.
 *
 * The map itself is no longer worked out here: the interface paints the whole country once, from the lake data
 * (`interface/papermap.ts`, `interface/paperink.ts`). The round chart (`CHART`, 1650 m round the valley), its sampled
 * ground and the 40 m lattice its fog and its water names lay on went with the fog of war (save version 6) and the
 * paper map (stage 7a).
 */
import { pingColour, standingPings } from '../../sim/index.ts';
import type { GameState, PlayerId } from '../../sim/index.ts';

// --- Pings ---------------------------------------------------------------------------------

/** A spot a crewmate marked for the crew: a mark on the map and the minimap, in that player's colour. */
export interface ChartPingModel {
  playerId: PlayerId;
  /** Where, in world metres. */
  x: number;
  z: number;
  /** The player's toque colour, `#rrggbb`: the colour the crew list and the compass know them by. */
  color: string;
}

let lastPings: unknown = null;
let lastPingModels: ChartPingModel[] = [];
const NO_PINGS: ChartPingModel[] = [];

/**
 * The pings standing, for the chart. The same array comes back while the state's list is the same one
 * (the rules replace it, they never change it in place), so whoever draws it can tell that nothing changed.
 */
export function chartPings(state: GameState): ChartPingModel[] {
  const source: unknown = state.pings;
  if (source === undefined) return NO_PINGS;
  if (source === lastPings) return lastPingModels;
  lastPings = source;
  lastPingModels = standingPings(state).map((ping) => ({
    playerId: ping.playerId, x: ping.x, z: ping.z, color: pingColour(ping.playerId),
  }));
  return lastPingModels;
}
