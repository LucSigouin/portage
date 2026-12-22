/** The title scene at Kettle Lake. Same shore and sunrise as the original loop,
 * with the hull and fittings of the journey Continue will open. The regular
 * world view draws it, including the reflection, on the game's one canvas. */
import * as THREE from 'three';
import { TUNING } from '../data/index.ts';
import { characterOf } from '../data/cast.ts';
import { terrainHeight } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import type { CameraPose } from '../client/contracts.ts';
import { drawFlora, drawNode } from './art/field.js';
import type { FieldFlora } from './art/field.js';
import { GU, inkMaterial } from './b2/palette.js';

type Point = { x: number; y: number; z: number };
const bearing = 138 * Math.PI / 180;
const sin = Math.sin(bearing), cos = Math.cos(bearing);
const step = (p: Point, ahead: number, right = 0, up = 0): Point =>
  ({ x: p.x + ahead * sin + right * cos, z: p.z - ahead * cos + right * sin, y: p.y + up });

function landing(): Point {
  const start = { x: -360, z: 1175, y: 0 };
  let shore = start;
  for (let i = 1; i <= 2500 && terrainHeight(shore.x, shore.z) > 0; i++) shore = step(start, i * .04);
  const place = step(shore, -.855);
  place.y = terrainHeight(place.x, place.z);
  return place;
}

type Branch = FieldFlora | 'cattail_stand' | 'berry_bush';
// Screen fraction, depth, size, turn, height and shade in the original lake painting.
const edge: [Branch, number, number, number, number, number, number][] = [
  ['spruce', .026, 4.8, 1.07, 1.4, -.17, .45],
  ['spruce', .098, 3.95, .84, -1.8, -.08, .42],
  ['pine', -.018, 3.3, 1.32, .29, -.11, .47],
  ['pine', .184, 5.7, .65, -3.06, -.4, .6],
  ['cattail_stand', .26, 6.97, .81, -.83, .03, .77],
  ['scrub', .291, 3.45, .78, .58, -.011, .49],
  ['cattail_stand', .38, 5.43, .203, .31, -.07, .84],
  ['sedge', .38, 2.1, .5, .93, .022, .55],
  ['stone', .917, 2.49, .35, -2, -.04, .54],
  ['sedge', .853, 2.48, .52, .15, -.03, .64],
  ['scrub', .949, 3.33, .49, -.4, -.022, .65],
  ['cattail_stand', .986, 6.49, .845, .15, -.02, .84],
  ['birch', 1.075, 5.74, .92, -1.88, 0, .77],
  ['birch', 1.022, 4.1, .82, -.28, -.06, .84],
];

export class LakeScene {
  readonly border = new THREE.Group();
  private readonly shore = landing();
  private elapsed = 0;
  private pending = 0;
  private previous = '';
  private aspect = 0;
  pose!: CameraPose;
  state!: GameState;

  constructor() {
    for (const [kind, , , scale, yaw, , dim] of edge) {
      const geometry = kind === 'cattail_stand' || kind === 'berry_bush' ? drawNode(kind, false) : drawFlora(kind);
      const colours = geometry.getAttribute('aColor');
      if (colours) for (let j = 0; j < colours.count; j++) {
        colours.setXYZ(j, colours.getX(j) * dim, colours.getY(j) * dim, colours.getZ(j) * dim);
      }
      const tree = new THREE.Mesh(geometry, inkMaterial);
      tree.rotation.y = yaw - bearing;
      tree.scale.setScalar(scale);
      this.border.add(tree);
    }
  }

  invalidate(): void { this.previous = ''; }

  private compose(aspect: number): void {
    const portrait = aspect < .91;
    const span = Math.tan(19 * Math.PI / 180) * 2 * Math.max(1, 1.68 / aspect);
    const distance = 5.9;
    const side = (portrait ? .25 : .29) * distance * span * aspect;
    const position = step(this.shore, -distance, -side, 1.398);
    this.pose = {
      position, target: step(position, distance, 0, -(portrait ? .228 : .048) * distance * span),
      fieldOfView: 360 / Math.PI * Math.atan(span / 2),
    };
    this.border.children.forEach((branch, i) => {
      const [, fraction, depth, , , height] = edge[i];
      const at = step(position, depth, (fraction - .5) * depth * span * aspect);
      const tree = edge[i][0] === 'pine' || edge[i][0] === 'spruce';
      // Keep the mast and rigging clear of foreground branches.
      const place = tree ? step(at, 0, -1.05) : at;
      branch.position.set(place.x, terrainHeight(place.x, place.z) + height, place.z);
      branch.visible = !portrait || (!tree && fraction > .92);
    });
    this.aspect = aspect;
  }

  /** A held frame costs no draw calls. A changed slot or viewport always gets a fresh frame. */
  advance(base: GameState, aspect: number, seconds: number, moving: boolean): boolean {
    const c = base.canoe;
    const character = characterOf(base.players[0]);
    const key = [character, c.hullTier, c.finish, c.sailRaised, c.lanternLit, c.rainProgress, ...c.attachments].join(':');
    this.pending = moving ? this.pending + seconds : 0;
    if (this.previous === key && this.aspect === aspect && this.pending < 1 / 24) return false;
    const dt = Math.min(this.pending, .1);
    this.pending = 0;
    this.elapsed += dt;
    if (this.aspect !== aspect) this.compose(aspect);
    if (this.previous !== key) {
      this.previous = key;
      const player = { ...base.players[0], mode: 'foot' as const, seat: null, position: this.shore,
        heading: bearing - .227, character };
      this.state = { ...base, players: [player], canoe: { ...c, beached: true, waterLevel: 0, heading: bearing - .541 },
        weather: { ...base.weather, kind: 'clear', nextKind: 'clear', stormLevel: 0 } };
    }
    const boat = this.state.canoe;
    const t = this.elapsed;
    const tall = boat.attachments.includes('mast_sail');
    const depth = tall ? 6.75 : boat.hullTier >= 2 ? 5 : 3.45;
    const centre = aspect < .91 ? .40 : .536;
    const across = (aspect < .91 ? .25 : .29) * 5.9;
    const right = ((centre - .5) * (5.9 + depth) - across) * Math.max(aspect, 1.68) * .689;
    boat.position = step(this.shore, depth, right, -.001 - this.shore.y + Math.sin(t * 1.34) * .012);
    boat.pitch = .005 + Math.cos(t * 1.34 - .45) * .004;
    boat.roll = Math.sin(t * 1.34 - .3) * .009;
    this.state.time = 6.12 * TUNING.time.hourSeconds + t;
    this.state.tick++;
    return true;
  }

  light(): void {
    GU.uSunDir.value.set(sin + cos * .116, .127, -cos + sin * .116).normalize();
    GU.uLightDir.value.set(Math.sin(bearing - 1.257), .61, -Math.cos(bearing - 1.257)).normalize();
    GU.uFogDensity.value = .00419;
    GU.uSunGlow.value = 1.4;
    GU.uSunColor.value.setRGB(1, .972, .816);
    GU.uSkyTop.value.setRGB(.28, .48, .54);
    GU.uSkyLow.value.setRGB(1, .638, .38);
    GU.uCloudLight.value.setRGB(1, .85, .61);
    GU.uCloud.value.setRGB(.54, .48, .42);
    GU.uFogColor.value.setRGB(.78, .737, .644);
    GU.uFarTint.value.setRGB(.74, .8, .78);
    GU.uWaterMid.value.setRGB(.17, .42, .49);
    GU.uWaterPale.value.setRGB(.23, .55, .62);
    GU.uWaterDeep.value.setRGB(.07, .25, .33);
    GU.uInkBlue.value.setRGB(.02, .12, .17);
    GU.uDark.value = .17;
    GU.uLight.value.setRGB(.97, .847, .71);
    GU.uShadowTint.value.setRGB(.49, .62, .74);
  }
}
