import type { Group, Mesh, Object3D, Vector3 } from 'three';
import type { CharacterId } from '../../data/cast.ts';
import type { ShoreView } from '../../sim/index.ts';

export interface HullDimensions { length: number; beam: number; depth: number; draft: number }

/** A hull lofted from the rules engine's dimensions, in B2's hull space: bow toward +z, y = 0 at the keel. */
export interface HullShape {
  HULL: { L: number; B: number; D: number; draft: number; seatZ: number; bowSeatZ: number; seatY: number; k: number;
    /** The floor you see inside, from the keel: just above the waterline. */
    floor: number };
  HL: number;
  hullPoint(t: number, s: number, inset?: number, out?: Vector3): Vector3;
  /** Half beam and gunwale height at hull-local z. */
  halfBeamAt(z: number): number;
  sheerAt(z: number): number;
}
export function makeHullShape(dimensions: HullDimensions): HullShape;
export function buildHull(shape: HullShape, tier?: number, finish?: import('../../data/finishes.ts').FinishId, fishBlaze?: boolean): Mesh;
export function buildBilge(shape: HullShape): Mesh;
/** crewed: someone kneels amidships, so the loose kit is shoved up against the thwart. Left out, B2's layout. */
export function buildStarterKit(shape: HullShape, crewed?: boolean, packed?: boolean): Mesh;
/** Leave the loose tin out of the kit while the player holds it by its wire handle. */
export function showStarterTin(kit: Mesh, aboard: boolean): void;

/** One side of a figure: the arm and leg meshes, and the hand's place. */
export interface Limbs { upper: Mesh; fore: Mesh; elbow: Mesh; mitt: Mesh; thigh: Mesh; shin: Mesh; knee: Mesh; boot: Mesh; H: Vector3; /** The shoulder and the elbow, in the figure's space. */ S: Vector3; E: Vector3 }

/** What a seated figure does besides paddle. */
export interface SeatedPose {
  /** The seat determines the resting grip and elbow room. */
  seat?: number;
  /** The bend of the course, from -1 (port) to 1 (starboard). */
  steering?: number;
  /** 1: kneeling on the floor, heels tucked under (the two places between the seats). */
  kneel?: number;
  /** Metres from the figure's origin down to the hull floor, for the knees. */
  floor?: number;
  /** 0..1: bailing with a tin, the paddle laid across the gunwales. `bailPhase` 0..1 is one scoop. */
  bail?: number;
  bailPhase?: number;
  /** The side the tin is emptied over. Defaults to the paddle side. */
  bailSide?: number;
  /** 0..1: slumped forward asleep. */
  sleep?: number;
  /** The hull's half beam along the stroke, metres. A wider hull takes the blade further out. Left out, 0.38. */
  beam?: number;
  /** The gunwale's highest above the figure's origin along the stroke, metres. Higher takes the lower hand up the shaft. Left out, 0.1. */
  gunwale?: number;
  /** The gunwale above the figure's origin where a paddle laid across it lies, metres: the resting paddle clears it. Left out, low. */
  rail?: number;
  /** Beside an outrigger's deck: how far out from the figure's centre the paddle's tip may reach. Left out, no limit. */
  well?: number;
  /** How far behind (negative) and ahead the blade may reach, metres from the figure. Left out, the full stroke. */
  span?: [number, number];
  /** 0..1 through a change of sides, coming over from the other side to `side`, low across the bow. Left out, settled. */
  cross?: number;
  /** How high the paddle is carried across the bow in a change of sides, metres above the figure's origin. Left out, at the lap. */
  carry?: number;
}
/** The share of a stroke the blade is pulled through the water, from the catch; the rest is the recovery. */
export const STROKE_PULL: number;

export interface Crew {
  /** The paddler and paddle. The model faces +z. */
  root: Group;
  /** The limbs, for reading what the figure wears and where its hands are. `H` is the hand, in the figure's space. */
  paddler: { L: Limbs; R: Limbs; paddle: Mesh };
  /** Seated stroke. phase 0..1, effort 0..1 (0 rests the paddle across the gunwales, its blade out on `side`), side +1 or -1. */
  paddle(seconds: number, phase: number, effort: number, side: number, more?: SeatedPose | null): { inWater: boolean; blade: Vector3; pull: number };
  /**
   * Ashore, without the paddle: it stays in the canoe. time: kept for callers, unused (standing still is still).
   * stride: radians of the walk cycle. moving 0..1. lying 0..1: stretched out flat. holding: right-hand grip (boolean or eased 0..1).
   * run: blend from the walk to the run. bank: turn from -1 (left) to 1 (right).
   * jump: how the figure holds itself in a jump (`look/jump-pose.ts`). Left out, or all 0: use the character’s resting stance at zero speed.
   * sole: unit ground normal in figure space. Omit for level ground.
   * shore: blend from the standing pose into the solo put-in's kneel and scoop.
   */
  stand(time: number, stride?: number, moving?: number, lying?: number, holding?: boolean | number, jump?: { trail: number; tuck: number; arms: number; crouch: number } | null, sole?: Vector3, shore?: ShoreView, run?: number, bank?: number, sitting?: number, height?: (x: number, z: number) => number): void;
  /** The paddle left in the canoe: laid across the gunwales in `holder`, a group placed as the seated figure would be. */
  leave(holder: Object3D, restSide?: number, rail?: number): void;
}
/** A crew member's colours. Left out, they are B2's paddler: ochre coat, red toque, blue-grey legs. */
export interface Outfit { coat?: string; toque?: string; legs?: string }
/** character: who to draw (`data/cast.ts`). Left out, the voyageur: the default paddler. */
export function createCrew(outfit?: Outfit, character?: CharacterId): Crew;
