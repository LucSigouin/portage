/**
 * Continue the last shot of First Light in the live world. All the way through the approach
 * the camera follows the actual walker. Looking around or walking off releases the framing
 * to the normal follow camera. The two close views only happen on an explicit interaction.
 */
import { FIRST_LEAN_TO, PUT_IN, bearingBetween, bearingDifference, distanceToHull, groundHeight } from '../sim/index.ts';
import type { GameState, ShorePhase, ShoreView, Vector3 } from '../sim/index.ts';
import type { CameraOptions, CameraPose, CameraSubject, CameraSurface, ChaseCamera } from './camera.ts';
import type { CameraInput } from './input.ts';

const radians = Math.PI / 180;
const mix = (from: number, to: number, t: number): number => from + (to - from) * t;
const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (time: number): number => {
  const t = clamp(time);
  return t * t * (3 - 2 * t);
};
const between = (a: Vector3, b: Vector3, t: number): Vector3 =>
  ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) });

/** Continue the last 1.5 seconds of the filmed orbit. Its bearing has settled
 * by now, but the camera is still pulling away from the player. Keep the same
 * projected scale as the 16:9 print while it dissolves, then ease out to the
 * player's actual framing, including portrait screens and custom fields of view. */
export function landingPose(play: CameraPose, p: Vector3, aspect: number, seconds: number): CameraPose {
  if (seconds >= 7.92) return play;
  const ramp = (start: number, end: number): number => ease((seconds - start) / (end - start));
  const pull = ramp(.58, 7.52);
  const wide = ramp(4.04, 7.83);
  const pan = -.034 - 1.2 * ramp(2.53, 7.74) - 2.086 * wide;
  const distance = 2.38 + 3.45 * pull + 4.88 * wide;
  const angle = 148 * radians;
  const target = {
    x: p.x + pan * Math.cos(angle), y: p.y + 1.248 - .122 * pull, z: p.z + pan * Math.sin(angle),
  };
  const eye = {
    x: target.x - distance * Math.sin(angle),
    y: p.y + 1.407 + .358 * ramp(1.82, 7.53) + 1.205 * wide,
    z: target.z + distance * Math.cos(angle),
  };
  const field = (31.3 + 11.8 * pull + 3.6 * wide) * radians;
  const fit = 2 * Math.atan(Math.tan(field / 2) * Math.max(1, (16 / 9) / aspect)) / radians;
  const release = 1 - (1 - clamp((seconds - 7.22) / .7)) ** 3;
  return {
    position: between(eye, play.position, release),
    target: between(target, play.target, release),
    fieldOfView: mix(fit, play.fieldOfView, release),
  };
}

/** A short tap uses the last drawn pose, including the moving shoulder and the player's field of view.
 * Follow the camera ray only as far as the nearby ground. A tap on the actual hull wins over its shadow. */
export function pickShore(state: GameState, pose: CameraPose, u: number, v: number, aspect: number): 'canoe' | Vector3 | null {
  const { position: eye, target } = pose;
  const a = bearingBetween(eye.x, eye.z, target.x, target.z);
  const b = Math.atan2(target.y - eye.y, Math.hypot(target.x - eye.x, target.z - eye.z));
  const span = Math.tan(pose.fieldOfView * radians / 2);
  const right = (2 * u - 1) * span * aspect, up = (1 - 2 * v) * span;
  const forward = Math.cos(b) - up * Math.sin(b);
  const dx = Math.sin(a) * forward + right * Math.cos(a);
  const dz = -Math.cos(a) * forward + right * Math.sin(a);
  const dy = Math.sin(b) + up * Math.cos(b);
  if (dy >= 0) return null;
  for (let step = 0.4; step < 18; step += 0.08) {
    const x = eye.x + dx * step, y = eye.y + dy * step, z = eye.z + dz * step;
    if (y <= state.canoe.position.y + 0.52 && distanceToHull(state, x, z) < 0.61) return 'canoe';
    if (y <= groundHeight(x, z)) return { x, y, z };
  }
  return null;
}

export class ShoreCamera {
  private phase?: ShorePhase;
  private free = false;
  private close = 0;
  private shoulder = 0;
  private release = 0;
  private last?: CameraPose;
  private cutFrom?: CameraPose;

  reset(camera: ChaseCamera, subject: CameraSubject, shore?: ShoreView): void {
    this.last = this.cutFrom = this.phase = undefined;
    this.free = false;
    this.release = this.close = this.shoulder = 0;
    if (shore && subject.mode === 'foot') {
      const { x, z } = subject.position;
      const onMark = Math.hypot(x - PUT_IN.edge.x, z - PUT_IN.edge.z) < 0.1;
      this.shoulder = onMark ? 0 : 1;
      camera.setOrbit({ yaw: 148 * radians });
    }
  }

  frame(
    camera: ChaseCamera, subject: CameraSubject, shore: ShoreView | undefined, input: CameraInput,
    chase: CameraPose, surface: CameraSurface, options: CameraOptions, aspect: number, dt: number,
  ): CameraPose {
    const phase = shore?.phase;
    const look = phase === 'look';
    const inspecting = phase === 'kneel' || phase === 'ready' || phase === 'bail';
    const moved = subject.moving || !!(input.yawDelta || input.pitchDelta || input.zoomDelta);
    const reduced = options.reduceMotion;
    const boarding = this.phase && !phase && subject.mode === 'canoe';
    if (phase !== this.phase) {
      // A manual orbit always wins. A new interaction can call up another shot.
      if (phase === 'kneel' || look) this.free = false;
      if (phase === 'walk' || phase === 'stroll') this.shoulder = 1;
      this.phase = phase;
    }
    if (!phase || (moved && !look)) this.free = true;
    if (this.free || !shore) {
      if (this.last) {
        this.cutFrom = this.last;
        this.last = undefined;
        this.release = 0;
      }
      if (!this.cutFrom) return chase;
      if (boarding) {
        camera.snapBehind(subject);
        chase = camera.update(subject, { yawDelta: 0, pitchDelta: 0, zoomDelta: 0, dragging: false }, options, surface, 0);
      }
      this.release += reduced ? 1 : dt / (subject.mode === 'canoe' ? 0.92 : 0.36);
      const from = this.cutFrom;
      if (this.release >= 1 || Math.hypot(from.position.x - chase.position.x, from.position.z - chase.position.z) > 16) {
        this.cutFrom = undefined;
        return chase;
      }
      const share = ease(this.release);
      return {
        position: between(from.position, chase.position, share), target: between(from.target, chase.target, share),
        fieldOfView: mix(from.fieldOfView, chase.fieldOfView, share),
      };
    }
    this.cutFrom = undefined;
    const p = subject.position;
    const lean = FIRST_LEAN_TO;
    const aim = bearingBetween(p.x, p.z, lean.x, lean.z);
    this.close += (Number(inspecting) - this.close) * (reduced ? 1 : 1 - Math.exp(-dt * 4.7));
    const close = this.close;
    const zoom = look ? (reduced ? 1 : ease(shore.seconds / 1.35)) : 0;
    const pan = phase === 'walk' || phase === 'stroll' ? (reduced ? 1 : ease(shore.seconds / 1.67)) : this.shoulder;
    const narrow = clamp((1.43 - aspect) / 0.86);
    const yaw = camera.yaw + bearingDifference(160 * radians, camera.yaw) * close;
    const angle = yaw + bearingDifference(aim, yaw) * zoom;
    const distance = mix(mix(10.71 - 4.88 * pan, 3.39, close), 0.66, zoom);
    const height = mix(mix(2.97 - 1.039 * pan, 1.75, close), 1.946, zoom);
    const focus = mix(mix(1.126 - 0.134 * pan, 0.684, close), 1.94, zoom);
    // At the wagon hold the same line of sight between the trees. A tall
    // viewport needs extra vertical field to keep both the walker and the car.
    const opening = (1 - pan) * (1 - close) * (1 - zoom);
    const offset = mix(mix(-3.32 + 3.076 * pan, -0.085, close), -0.42, zoom) * (1 - 0.45 * narrow * (1 - opening)) - .54 * narrow * opening;
    const normal = mix(mix(46.7 - 3.6 * pan, 38.4, close) * options.fieldOfView / 60, 6.1, zoom) * (1 + 0.48 * narrow);
    const wide = 2 * Math.atan(Math.tan(46.7 * options.fieldOfView / 120 * radians) * 1.43 / aspect) / radians;
    const fieldOfView = mix(normal, Math.max(normal, Math.min(111, wide)), opening);
    const target = { x: p.x + offset * Math.cos(angle), y: p.y + focus, z: p.z + offset * Math.sin(angle) };
    const eye = { x: target.x - distance * Math.sin(angle), y: p.y + height, z: target.z + distance * Math.cos(angle) };
    eye.y = Math.max(eye.y, surface.ground(eye.x, eye.z) + 0.37);
    if (zoom > 0) {
      const scale = distance / Math.hypot(lean.x - eye.x, lean.z - eye.z);
      target.x = mix(target.x, eye.x + (lean.x - eye.x) * scale, zoom);
      target.z = mix(target.z, eye.z + (lean.z - eye.z) * scale, zoom);
      target.y = mix(target.y, eye.y + (surface.ground(lean.x, lean.z) + 1.13 - eye.y) * scale, zoom);
    }
    return this.last = { position: eye, target, fieldOfView };
  }
}
