/**
 * The camera: a chase camera behind the canoe, a follow camera on foot, and a
 * slow orbit for the lobby. The client owns it and hands the world view a
 * plain pose every frame. No Three.js and no DOM in here.
 *
 * On foot the camera never turns by itself (Luc gets motion sick, and the keys
 * go by the camera: a camera that swung round behind the figure turned the
 * keys with it, so holding D walked a circle). Only the mouse turns it. Its
 * look-at point stays on the figure, so when the figure stops the view stops
 * on the same frame, with no glide after it.
 *
 * Angles use the game's bearing convention: `yaw` is the bearing the camera
 * looks along (0 = north, clockwise), so it goes straight into
 * `StepInput.cameraYaw`. `pitch` is the camera's elevation above the subject.
 */
import { bearingDifference, playerOf, terrainHeight, waterRoughnessAt, waveHeight } from '../sim/index.ts';
import type { GameState, PlayerId, StepInput, Vector3 } from '../sim/index.ts';
import type { CameraInput } from './input.ts';
import { LOBBY_FOCUS_HEIGHT, LOBBY_PITCH, LOBBY_UNFRAMED } from './lobbyframe.ts';
import type { LobbyFraming } from './lobbyframe.ts';

/** Where the camera is, what it looks at, and its vertical field of view in degrees. */
export interface CameraPose {
  position: Vector3;
  target: Vector3;
  fieldOfView: number;
}

/** What the camera follows. */
export interface CameraSubject {
  mode: 'canoe' | 'foot';
  position: Vector3;
  /** Bearing the canoe points or the player faces. */
  heading: number;
  /** True while the subject is travelling. Auto-recentre only acts then. */
  moving: boolean;
}

export interface CameraOptions {
  /** Vertical field of view, degrees. */
  fieldOfView: number;
  /** Aboard: swing back behind the canoe's heading when the mouse is left alone. Never on foot. */
  autoCentre: boolean;
  /** Accessibility: no wave bob, slower recentring. */
  reduceMotion: boolean;
}

/** Heights the camera must stay above. Injected so tests can use flat ground. */
export interface CameraSurface {
  ground(x: number, z: number): number;
  water(x: number, z: number): number;
  drawn?: {
    height(x: number, z: number): number;
    campFloor(x: number, z: number): number;
    footing(position: Vector3): { floor: number };
    slope(x: number, y: number, z: number, dx: number, dz: number, span: number, walking?: boolean): number;
  };
}

interface ModeTuning {
  /** Height of the look-at point above the subject, metres. */
  focusHeight: number;
  defaultDistance: number;
  minimumDistance: number;
  maximumDistance: number;
  defaultPitch: number;
  /** Auto-recentre rate, per second. 0: never. */
  recentreRate: number;
}

export const CAMERA_TUNING: Readonly<Record<'canoe' | 'foot', ModeTuning>> = {
  canoe: { focusHeight: 1.1, defaultDistance: 8.5, minimumDistance: 4, maximumDistance: 28, defaultPitch: 0.36, recentreRate: 1.6 },
  foot: { focusHeight: 1.5, defaultDistance: 6, minimumDistance: 2.5, maximumDistance: 18, defaultPitch: 0.34, recentreRate: 0 },
};

export const MINIMUM_PITCH = 0.06;
export const MAXIMUM_PITCH = 1.35;
/** The camera stays this far above the ground and the water, metres. */
export const SURFACE_CLEARANCE = 0.35;
/** Seconds the mouse must be left alone before the camera recentres. */
export const RECENTRE_DELAY_SECONDS = 1.2;
/** A subject that moves further than this in one frame was teleported: snap, do not glide. */
const SNAP_DISTANCE = 15;
/**
 * Stepping ashore, the look-at point glides from the canoe to the figure, at least this fast (metres a second, more
 * than a run, so it gets there even while the player runs off). Once there it stays on the figure.
 */
const FOOT_CATCH_UP_SPEED = 6;

const clamp = (value: number, minimum: number, maximum: number): number => Math.max(minimum, Math.min(maximum, value));

/** Camera position on the orbit sphere around `focus`. */
export function orbitPosition(focus: Vector3, yaw: number, pitch: number, distance: number): Vector3 {
  const horizontal = distance * Math.cos(pitch);
  return {
    x: focus.x - Math.sin(yaw) * horizontal,
    y: focus.y + distance * Math.sin(pitch),
    z: focus.z + Math.cos(yaw) * horizontal,
  };
}

/**
 * Lift a camera position so it, and its line of sight to the focus, clear
 * the ground and the water. Only `y` changes.
 */
export function liftAboveSurface(position: Vector3, focus: Vector3, surface: CameraSurface, clearance = SURFACE_CLEARANCE): Vector3 {
  let y = position.y;
  for (const share of [0.25, 0.5, 0.75, 1]) {
    const x = focus.x + (position.x - focus.x) * share;
    const z = focus.z + (position.z - focus.z) * share;
    const floor = Math.max(surface.ground(x, z), surface.water(x, z)) + clearance;
    const sightLine = focus.y + (y - focus.y) * share;
    if (sightLine < floor) y = focus.y + (floor - focus.y) / share;
  }
  return { x: position.x, y, z: position.z };
}

/** Move a bearing toward another by an eased share, the short way round. */
export function easeBearing(current: number, target: number, share: number): number {
  return current + bearingDifference(target, current) * clamp(share, 0, 1);
}

/** The surface the live game uses: the shared terrain and wave functions. */
export function surfaceFromState(state: GameState, drawn?: CameraSurface['drawn']): CameraSurface {
  return {
    ground: terrainHeight,
    drawn,
    water: (x, z) => waveHeight(x, z, state.time, waterRoughnessAt(x, z, state.weather.stormLevel)),
  };
}

function footHeight(p: Vector3, surface: CameraSurface): number {
  return surface.drawn?.footing(p).floor ?? p.y;
}

/** Keep the boots in view when walking downhill. Raise the eye along the
 * same orbit. This preserves zoom, mouse bearing and the player's pitch
 * setting on the other side of the hill. */
function footOrbit(focus: Vector3, yaw: number, pitch: number, distance: number, surface: CameraSurface): Vector3 {
  const ground = surface.drawn;
  if (ground && distance > 0) {
    const span = distance * Math.cos(pitch);
    const feet = focus.y - CAMERA_TUNING.foot.focusHeight;
    const ankle = Math.max(feet, ground.height(focus.x, focus.z)) + .06;
    const rise = focus.y - ankle - SURFACE_CLEARANCE;
    const required = ground.slope(focus.x, ankle, focus.z, -Math.sin(yaw), Math.cos(yaw), span, true);
    // The line from the ankle to an eye at elevation a has slope
    // (rise + distance sin a) / (distance cos a). Solve for a once.
    if (required * span > rise + distance * Math.sin(pitch)) {
      const clear = Math.atan(required) - Math.asin(clamp(rise / (distance * Math.hypot(1, required)), -1, 1));
      pitch = clamp(clear, pitch, 1.48);
    }
  }
  return orbitPosition(focus, yaw, pitch, distance);
}

/**
 * What the camera follows in a game state: the player with `playerId`, or
 * the canoe when they are aboard. `input` is the intent the last step ran with: on foot the state carries no speed, so walking is read from it.
 */
export function subjectFromState(state: GameState, input: Pick<StepInput, 'moveX' | 'moveY'>, playerId: PlayerId = 0): CameraSubject {
  const player = playerOf(state, playerId);
  if (player.mode === 'canoe') {
    return {
      mode: 'canoe', position: state.canoe.position, heading: state.canoe.heading,
      moving: Math.abs(state.canoe.speed) > 0.3,
    };
  }
  return {
    mode: 'foot', position: player.position, heading: player.heading,
    moving: Math.hypot(input.moveX, input.moveY) > 0.01,
  };
}

/** Radians a second: once round in nine seconds. */
const LOOK_AROUND_RATE = (2 * Math.PI) / 9;

export class ChaseCamera {
  /** Bearing the camera looks along. Feed it to `StepInput.cameraYaw`. */
  yaw = 0;
  pitch = CAMERA_TUNING.canoe.defaultPitch;
  distance = CAMERA_TUNING.canoe.defaultDistance;
  private mode: 'canoe' | 'foot' | null = null;
  private focus: Vector3 = { x: 0, y: 0, z: 0 };
  private secondsSinceOrbit = Infinity;
  /** On foot: true once the look-at point has reached the figure. From then on it stays on it exactly. */
  private onFigure = false;
  /** A distance placed by hand (`setOrbit`), or null. While it holds, the zoom limits do not act. */
  private heldDistance: number | null = null;
  private departing = false;
  /** Radians left of a look round the canoe (`lookAround`). */
  private sweep = 0;

  /** Jump straight behind the subject: a new game, a load, a respawn. */
  snapBehind(subject: CameraSubject, departure = false): void {
    const tuning = CAMERA_TUNING[subject.mode];
    this.mode = subject.mode;
    this.yaw = subject.heading;
    this.pitch = tuning.defaultPitch;
    this.distance = tuning.defaultDistance;
    this.focus = { x: subject.position.x, y: subject.position.y + tuning.focusHeight, z: subject.position.z };
    this.secondsSinceOrbit = Infinity;
    this.onFigure = subject.mode === 'foot';
    this.heldDistance = null;
    // The first scoop is seen across the near gunwale. Hold this pose without
    // a timer until the canoe moves, or the player takes the camera.
    this.departing = departure && subject.mode === 'canoe';
    if (this.departing) {
      this.yaw -= 0.55;
      this.pitch = 0.15;
      this.distance = 5.8;
    }
  }

  /**
   * One slow turn round the canoe and back (feedback 64). The key again, or a hand on the mouse, stops it there.
   * With reduced camera motion there is no glide: each press looks a quarter turn further round.
   */
  lookAround(): void {
    this.departing = false;
    this.sweep = this.sweep > 0 ? 0 : 2 * Math.PI;
  }

  private stepSweep(orbiting: boolean, reduceMotion: boolean, frameSeconds: number): void {
    if (this.sweep <= 0) return;
    if (orbiting || this.mode !== 'canoe') {
      this.sweep = 0;
      return;
    }
    const step = reduceMotion ? Math.PI / 2 : Math.min(this.sweep, LOOK_AROUND_RATE * frameSeconds);
    this.yaw += step;
    this.sweep = reduceMotion ? 0 : this.sweep - step;
    // The camera's own way back behind the canoe waits until the look is over.
    this.secondsSinceOrbit = 0;
  }

  /**
   * Place the camera by hand, for staged shots. A distance set here is held as it is, also past the game's own
   * zoom limits and across boarding or stepping ashore, until the wheel is turned: a staged picture from 200 m
   * is a picture from 200 m.
   */
  setOrbit(orbit: { yaw?: number; pitch?: number; distance?: number }): void {
    this.departing = false;
    if (orbit.yaw !== undefined) this.yaw = orbit.yaw;
    if (orbit.pitch !== undefined) this.pitch = clamp(orbit.pitch, MINIMUM_PITCH, MAXIMUM_PITCH);
    if (orbit.distance !== undefined) {
      this.distance = orbit.distance;
      this.heldDistance = orbit.distance;
    }
    this.secondsSinceOrbit = 0;
  }

  update(
    subject: CameraSubject,
    input: CameraInput,
    options: CameraOptions,
    surface: CameraSurface,
    frameSeconds: number,
  ): CameraPose {
    const tuning = CAMERA_TUNING[subject.mode];
    if (this.mode === null) this.snapBehind(subject);
    if (this.mode !== subject.mode) {
      // Boarding or stepping ashore: keep the view direction, take the new mode's framing.
      this.departing = false;
      this.mode = subject.mode;
      this.distance = tuning.defaultDistance;
      this.onFigure = false;
    }

    // Orbit and zoom from the mouse.
    const orbiting = input.dragging || input.yawDelta !== 0 || input.pitchDelta !== 0;
    if (orbiting || input.zoomDelta !== 0 || !options.autoCentre || options.reduceMotion) this.departing = false;
    this.yaw += input.yawDelta;
    this.pitch = clamp(this.pitch + input.pitchDelta, MINIMUM_PITCH, MAXIMUM_PITCH);
    if (input.zoomDelta !== 0) this.heldDistance = null;
    this.distance = this.heldDistance ?? clamp(this.distance * Math.exp(input.zoomDelta), tuning.minimumDistance, tuning.maximumDistance);
    this.secondsSinceOrbit = orbiting ? 0 : this.secondsSinceOrbit + frameSeconds;

    this.stepSweep(orbiting, options.reduceMotion, frameSeconds);

    // Aboard, swing back behind the canoe once the mouse has been left alone. On foot, never: only the mouse turns it.
    if (options.autoCentre && tuning.recentreRate > 0 && subject.moving && this.secondsSinceOrbit >= RECENTRE_DELAY_SECONDS) {
      const rate = tuning.recentreRate * (options.reduceMotion ? 0.5 : 1);
      const share = 1 - Math.exp(-rate * frameSeconds);
      this.yaw = easeBearing(this.yaw, subject.heading, share);
      if (this.departing) {
        this.pitch += (tuning.defaultPitch - this.pitch) * share;
        this.distance += (tuning.defaultDistance - this.distance) * share;
        if (Math.abs(this.distance - tuning.defaultDistance) < 0.001) this.departing = false;
      }
    }
    // Keep the bearing small so it never loses precision.
    this.yaw = bearingDifference(this.yaw, 0);

    // Aboard, the look-at point trails the canoe a little; with reduced motion it ignores the wave bob.
    const restingHeight = subject.mode === 'canoe' && options.reduceMotion ? 0 : subject.position.y;
    const goal = { x: subject.position.x, y: restingHeight + tuning.focusHeight, z: subject.position.z };
    const jump = Math.hypot(goal.x - this.focus.x, goal.z - this.focus.z);
    if (jump > SNAP_DISTANCE || this.onFigure) {
      // On foot, once on the figure, the look-at point is the figure's: the figure's own easing is the only easing.
      this.focus = goal;
    } else if (subject.mode === 'foot') {
      // Just ashore: glide to the figure, eased, and never slower than a run, so it arrives.
      const gap = Math.hypot(goal.x - this.focus.x, goal.y - this.focus.y, goal.z - this.focus.z);
      const move = Math.max(gap * (1 - Math.exp(-12 * frameSeconds)), FOOT_CATCH_UP_SPEED * frameSeconds);
      if (move >= gap) {
        this.focus = goal;
        this.onFigure = true;
      } else {
        const share = move / gap;
        this.focus = {
          x: this.focus.x + (goal.x - this.focus.x) * share,
          y: this.focus.y + (goal.y - this.focus.y) * share,
          z: this.focus.z + (goal.z - this.focus.z) * share,
        };
      }
    } else {
      const follow = 1 - Math.exp(-12 * frameSeconds);
      const bob = 1 - Math.exp(-3 * frameSeconds);
      this.focus = {
        x: this.focus.x + (goal.x - this.focus.x) * follow,
        y: this.focus.y + (goal.y - this.focus.y) * bob,
        z: this.focus.z + (goal.z - this.focus.z) * follow,
      };
    }

    const target = { ...this.focus };
    const walking = subject.mode === 'foot' && this.onFigure;
    if (walking) target.y = footHeight(subject.position, surface) + tuning.focusHeight;
    const eye = walking ? footOrbit(target, this.yaw, this.pitch, this.distance, surface)
      : orbitPosition(target, this.yaw, this.pitch, this.distance);
    const position = liftAboveSurface(eye, target, surface);
    return { position, target, fieldOfView: options.fieldOfView };
  }
}

/**
 * The lobby backdrop: a slow circle around the canoe. `framing` (`lobbyframe.ts`) is how far out the circle runs
 * for the canoe that is drawn and how far left of it the camera looks, so the canoe sits whole in the painted
 * part of the sheet. Without it the canoe is in the middle of the window, 13 m off, as it always was.
 */
export function lobbyCameraPose(
  subject: Vector3,
  elapsedSeconds: number,
  options: CameraOptions,
  surface: CameraSurface,
  framing: LobbyFraming = LOBBY_UNFRAMED,
): CameraPose {
  const focus = { x: subject.x, y: LOBBY_FOCUS_HEIGHT, z: subject.z };
  const yaw = 0.6 + (options.reduceMotion ? 0 : elapsedSeconds * 0.05);
  const position = liftAboveSurface(orbitPosition(focus, yaw, LOBBY_PITCH, framing.distance), focus, surface);
  if (framing.turn === 0) return { position, target: focus, fieldOfView: options.fieldOfView };
  // Look to the left of the canoe, as far off and as low as the canoe is: the canoe moves to the right of the window.
  const reach = Math.hypot(focus.x - position.x, focus.z - position.z);
  const bearing = yaw - framing.turn;
  const target = { x: position.x + Math.sin(bearing) * reach, y: focus.y, z: position.z - Math.cos(bearing) * reach };
  return { position, target, fieldOfView: options.fieldOfView };
}

/** A still view of the player, chalk circles and nearby stations. Keep the
 * familiar low angle where possible. At a crest the old aim point could be
 * underground, so test the actual sight lines before choosing an elevation. */
export function campCameraPose(
  subject: CameraSubject, surface: CameraSurface, sites: readonly { x: number; z: number }[] = [], aspect = 16 / 9,
): CameraPose {
  const { position, heading } = subject;
  const ground = surface.drawn?.campFloor ?? surface.ground;
  const fx = Math.sin(heading), fz = -Math.cos(heading);
  const floor = footHeight(position, surface);
  const points = [{ ...position, y: floor + .1, radius: .42, height: 2 },
    ...sites.map(p => ({ ...p, y: ground(p.x, p.z) + .04, radius: 1, height: 1.55 }))];
  const fieldOfView = 56;
  const tanY = .84 * Math.tan(fieldOfView * Math.PI / 360);
  const tanX = tanY * aspect;
  const fit = (pitch: number) => {
    const c = Math.cos(pitch), s = Math.sin(pitch);
    let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
    for (const p of points) {
      const x = p.x - position.x, z = p.z - position.z;
      const side = -x * fz + z * fx;
      const forward = x * fx + z * fz;
      // Project both ends of each subject onto the sides of the view
      // frustum. An object behind the player needs more room than one
      // ahead. Centre between the upper and lower limits on each axis.
      for (const y of [p.y - floor, p.y + p.height - floor]) {
        const up = forward * s + y * c;
        const depth = (forward - p.radius) * c - y * s;
        left = Math.min(left, side - p.radius + depth * tanX);
        right = Math.max(right, side + p.radius - depth * tanX);
        bottom = Math.min(bottom, up - p.radius * s + depth * tanY);
        top = Math.max(top, up + p.radius * s - depth * tanY);
      }
    }
    const side = (left + right) / 2, up = (bottom + top) / 2;
    const target = {
      x: position.x - fz * side + fx * up * s,
      y: floor + up * c,
      z: position.z + fx * side + fz * up * s,
    };
    const distance = Math.max(sites.length ? 6 : 5, (right - left) / (2 * tanX), (top - bottom) / (2 * tanY));
    return { position: orbitPosition(target, heading, pitch, distance), target, fieldOfView };
  };
  const clear = (eye: Vector3) => points.every(p => {
    const dx = eye.x - p.x, dz = eye.z - p.z;
    const span = Math.hypot(dx, dz);
    if (surface.drawn && span > 1e-6) {
      const slope = surface.drawn.slope(p.x, p.y - .02, p.z, dx / span, dz / span, span);
      return slope * span <= eye.y - p.y - SURFACE_CLEARANCE;
    }
    const steps = Math.max(1, Math.ceil(span / .35));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const h = ground(p.x + dx * t, p.z + dz * t);
      if (p.y + (eye.y - p.y) * t < h + .02 + t * SURFACE_CLEARANCE) return false;
    }
    return true;
  });
  for (const pitch of [.51, .7, .88, 1.05, 1.22, 1.36, 1.48]) {
    const pose = fit(pitch);
    if (clear(pose.position)) return pose;
  }
  // A spread across two terraces needs a view over the lip of both.
  const pose = fit(1.54);
  for (let i = 0; i < 5 && !clear(pose.position); i++) pose.position.y += 4;
  return pose;
}
