/**
 * The last act's clock (LORE.md, ending A): Dad's signal fire at the cairn catches, the bush plane answers, and the
 * ending card comes up. Every number is seconds after the fire is lit (`GameState.beaconLitAt`), on the game's own
 * clock, so every screen in a crew sees the same fire and the same plane at the same moment, and a paused game holds
 * them still. The rules keep two things (`sim/lastact.ts`): when the fire was lit, and that the plane has passed.
 * The look draws from these numbers alone (`look/signal-fire.ts`, `look/bush-plane.ts`).
 */
export const LAST_ACT = {
  /** From the first flame to a fire roaring through the whole stack. */
  catchSeconds: 16,
  /** When the green boughs on top start to smoke white: the call a plane can see from forty miles (jar 24). */
  smokeSeconds: 7,
  /** The plane is over the fire: `plane_passed`. */
  planeOverSeconds: 44,
  /** The ending card opens this long after the fire is lit, once the plane has gone on. */
  endingCardSeconds: 54,
  /** Seconds either side of the pass that the plane is drawn: out of the south murk, and away north. */
  planeFrom: -30,
  planeTo: 22,
  /** Ground speed, metres a second: a float plane low and slow. */
  planeSpeed: 48,
  /** How far beside the fire its line runs, metres: past the smoke column, not through it. */
  planeAside: 18,
  /** Height over the water as it passes the fire, metres: low enough to read the floats. */
  planeHeight: 34,
  /**
   * Its way, a compass bearing in radians (0 north, -z; a quarter turn east, +x): from the south-south-east,
   * up the lake, over the cairn and on north-north-west. It comes the way the crew came.
   */
  planeBearing: -0.32,
} as const;
