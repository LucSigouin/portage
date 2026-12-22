/**
 * World-anchored marks, drawn by the view over the finished sheet: island
 * names (the route ahead), a sketch over nearby supplies, and survivors'
 * names. A landing has no mark: a canoe lands on any shore. Each is a small
 * hand-drawn tag that stays the same size on screen and is pinned to a point
 * in the world.
 *
 * They are drawn after the pen and the paper, so they never get an outline
 * and never crawl: a mark only moves when its anchor or the camera does.
 */
import * as THREE from 'three';
import type { IslandId, NodeTypeId } from '../data/index.ts';
import { PAL } from './b2/palette.js';

const INK = PAL.ink;
const FONT = 'italic 600 34px "Iowan Old Style", Georgia, "Times New Roman", serif';

interface Mark {
  sprite: THREE.Sprite;
  /** Width over height of the drawing. */
  aspect: number;
}

function textureFrom(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function spriteFrom(map: THREE.CanvasTexture): Mark {
  const material = new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false });
  const sprite = new THREE.Sprite(material);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 10;
  sprite.visible = false;
  return { sprite, aspect: map.image.width / map.image.height };
}

/** A name on a slip of paper, with a brushed underline. */
function nameTag(text: string): Mark {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  let width = 160;
  if (context) {
    context.font = FONT;
    width = Math.ceil(context.measureText(text).width) + 36;
  }
  canvas.width = width;
  canvas.height = 60;
  if (context) {
    // The slip: paper with a pen line round it that does not quite close.
    context.fillStyle = 'rgba(243, 235, 217, 0.88)';
    context.beginPath();
    context.moveTo(8, 6);
    context.quadraticCurveTo(width / 2, 2, width - 7, 7);
    context.quadraticCurveTo(width - 3, 30, width - 8, 53);
    context.quadraticCurveTo(width / 2, 57, 7, 52);
    context.quadraticCurveTo(4, 28, 8, 6);
    context.fill();
    context.strokeStyle = INK;
    context.lineWidth = 1.6;
    context.stroke();
    context.font = FONT;
    context.fillStyle = INK;
    context.textBaseline = 'middle';
    context.fillText(text, 18, 28);
    context.strokeStyle = PAL.rust;
    context.lineWidth = 2.4;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(18, 47);
    context.quadraticCurveTo(width / 2, 44, width - 20, 48);
    context.stroke();
  }
  return spriteFrom(textureFrom(canvas));
}

/** A quick field sketch of what to look for, with one folded tip at its foot. */
const SKETCH = {
  driftwood_pile: 'log', birch: 'bark', spruce: 'log',
  cattail_stand: 'reed', garden_bed: 'leaf', berry_bush: 'berries', apple_tree: 'apple', mushroom_log: 'mushroom',
  stone_outcrop: 'stone', clay_bank: 'clay', rain_barrel: 'water', fishing_spot: 'fish',
  crate: 'cache', attic: 'cache', shed: 'cache', junk_heap: 'cache', boat_wreck: 'cache',
  machinery: 'cache', wreck_buoy: 'cache', cache: 'cache', message_bottle: 'letter', beacon_lamp: 'fire',
} as const satisfies Record<NodeTypeId, string>;
type Sketch = (typeof SKETCH)[NodeTypeId] | 'tip' | 'gum';

function lootSketch(kind: Sketch, pinned: boolean): THREE.CanvasTexture {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 96;
  const c = paper.getContext('2d');
  if (c) {
    c.lineJoin = c.lineCap = 'round';
    // Leave the ground visible between strokes. Only the outside contour gets a light keyline.
    const wash = (shape: string, colour: string, rim = false) => {
      const path = new Path2D(shape);
      if (rim) {
        c.strokeStyle = '#fff2d1';
        c.lineWidth = 13;
        c.stroke(path);
      }
      c.fillStyle = colour;
      c.fill(path);
      c.strokeStyle = INK;
      c.lineWidth = rim ? 5 : 4;
      c.stroke(path);
    };
    const pen = (line: string, colour = INK, width = 4) => {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.stroke(new Path2D(line));
    };
    if (kind === 'tip') {
      wash('M13 35 Q32 40 48 54 Q63 41 82 33 Q71 60 48 81 Q24 60 13 35Z', '#efb956', true);
    } else {
      if (pinned) {
        // A scrap of paper and a red drawing pin, like the one on the recipe.
        wash('M8 16 L76 8 87 67 60 72 47 87 36 75 13 78Z', '#fff1ca', true);
        c.save();
        c.translate(11, 14);
        c.scale(.72, .72);
      } else wash('M32 65 L64 64 48 87Z', '#efb956', true);
      switch (kind) {
        case 'log':
          wash('M19 36 L39 24 38 15 47 12 51 19 59 15 C80 7 95 40 78 51 L39 72 C18 81 2 49 19 36Z', '#c77e46', true);
          wash('M20 36 C40 28 55 65 36 72 C16 78 1 44 20 36Z', '#ffda8b');
          pen('M25 48 Q35 48 33 60 M47 39 L68 27 M54 56 L78 42');
          break;
        case 'bark':
          wash('M17 67 Q34 55 22 34 C4 6 43 8 76 13 Q91 26 73 42 L65 29 Q77 55 58 72Z', '#ffe7ad', true);
          pen('M22 34 L65 29 Q56 13 76 13 M30 43 l15 -2 M59 53 l-9 2 M32 59 l7 1');
          break;
        case 'gum':
          wash('M49 9 C42 31 19 33 21 54 C24 84 76 82 75 51 Q74 35 49 9Z', '#f8ad28', true);
          pen('M36 58 Q32 49 42 41', '#fff7bf', 7);
          pen('M51 65 Q63 63 65 55', '#af532a', 6);
          break;
        case 'reed':
          wash('M46 74 Q39 49 14 28 Q33 30 47 47 L44 39 Q35 40 34 29 L32 16 Q33 6 43 8 Q50 9 51 19 L53 30 Q53 36 50 38 L53 54 Q60 29 81 18 Q63 46 56 73Z', '#afc36c', true);
          wash('M35 31 L32 16 C31 5 49 5 50 16 L53 30 C54 41 36 44 35 31Z', '#bb6633');
          break;
        case 'leaf':
          wash('M19 71 Q13 27 80 11 Q78 74 31 68 L19 77Z', '#9ac567', true);
          pen('M26 67 L62 32 M46 47 L45 34');
          break;
        case 'berries':
          wash('M45 34 Q46 15 77 11 Q73 35 58 37 C86 41 82 69 62 67 C54 83 28 78 30 62 C6 60 10 25 35 32 L29 18Z', '#aebc64', true);
          wash('M15 46 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0 M46 48 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0', '#7198b3');
          wash('M29 60 a17 17 0 1 0 34 0 a17 17 0 1 0 -34 0', '#577598');
          pen('M25 42 l2 -2 M58 43 l3 -2 M40 57 l3 -3', PAL.paper, 5);
          break;
        case 'apple':
          wash('M46 29 Q44 14 71 10 Q69 24 57 28 C92 20 79 85 49 72 C15 85 3 17 39 28 L35 16Z', '#a6b85d', true);
          wash('M47 32 C86 10 84 85 49 72 C15 85 2 13 47 32Z', '#e56239');
          pen('M29 49 Q28 41 34 39', '#ffdb94', 6);
          break;
        case 'mushroom':
          wash('M36 48 Q5 52 13 36 Q25 12 49 13 Q74 14 84 40 Q86 49 59 48 L64 69 Q48 77 31 69Z', '#ffe4ac', true);
          wash('M13 36 Q25 12 49 13 Q74 14 84 40 Q88 53 16 46 Q9 45 13 36Z', '#cc7441');
          pen('M29 32 L38 25', '#ffcf83', 5);
          break;
        case 'stone':
          wash('M10 57 L27 26 57 18 81 38 85 62 52 72 20 69Z', '#a1b6bd', true);
          wash('M39 46 L64 39 81 38 85 62 52 72Z', '#637c8e');
          pen('M27 26 L39 46 20 68 M64 39 L57 18');
          break;
        case 'clay':
          // Rolled clay with a pale seam, distinct from the facets of stone.
          wash('M11 60 Q8 47 23 41 C12 16 51 14 72 23 Q87 26 75 43 C95 57 76 72 62 71 L26 72 Q12 72 11 60Z', '#c86b40', true);
          wash('M20 39 Q44 26 77 38 L73 50 Q41 43 15 55Z', '#ffbb79');
          pen('M31 60 Q45 55 65 59', '#ffe2a0', 5);
          break;
        case 'water':
          wash('M48 9 C40 27 21 37 23 53 C28 86 76 79 73 49 Q72 36 48 9Z', '#62b8ce', true);
          pen('M41 61 Q31 56 38 43', '#fff2d1', 6);
          break;
        case 'fish':
          wash('M10 26 L31 39 Q57 14 86 44 Q64 78 30 53 L10 68 Q20 46 10 26Z', '#8fc7bb', true);
          pen('M61 30 Q50 46 62 60 M66 42 h1', INK, 5);
          pen('M30 50 Q46 61 54 56', '#f8d787', 5);
          break;
        case 'cache':
          wash('M15 31 L30 29 31 18 Q46 12 65 16 L67 27 80 26 83 66 16 70Z', '#c5753b', true);
          wash('M39 29 L39 22 57 21 58 28Z', PAL.paper);
          wash('M13 31 L81 26 83 45 13 49Z', '#f1b856');
          wash('M42 41 L55 40 55 55 43 56Z', '#fff0b1');
          break;
        case 'letter':
          wash('M11 25 L80 20 85 67 14 72Z', '#fff0bf', true);
          pen('M12 27 L49 51 80 22');
          wash('M40 50 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0', '#d64a2b');
          break;
        case 'fire':
          wash('M42 9 Q62 21 60 41 L71 31 C94 78 35 90 22 61 Q15 49 30 32 L33 46 Q47 34 42 9Z', '#ea6337', true);
          wash('M48 41 Q25 68 48 72 Q67 69 48 41Z', '#ffdf72');
          break;
      }
      if (pinned) {
        c.restore();
        pen('M64 31 L72 18', INK, 5);
        wash('M64 18 C61 4 85 1 85 14 C86 30 65 28 64 18Z', '#ce3924', true);
        pen('M71 13 l2 -1', '#fff0cf', 4);
      }
    }
  }
  // These small washes are painted in display colours. Keep the pen dark
  // when the final sprite pass writes to the sRGB canvas.
  const texture = textureFrom(paper);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A red jam lid over the first letter, a carpenter's bench over a
 * checked patch of ground. The paper rim keeps both visible in the bush. */
function fieldMark(kind: 'note' | 'bench' | 'gleam'): Mark {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 128;
  const c = paper.getContext('2d');
  if (c) {
    const paint = (outline: string, colour: string, width = 5, pen = INK) => {
      const path = new Path2D(outline);
      c.fillStyle = colour;
      c.fill(path);
      c.strokeStyle = pen;
      c.lineWidth = width;
      c.stroke(path);
    };
    c.lineJoin = 'round';
    c.lineCap = 'round';
    if (kind === 'gleam') {
      paint('M96 2 Q99 23 119 26 Q99 29 96 50 Q92 30 72 26 Q92 23 96 2Z', '#fff7c2', 4, '#bd381b');
    } else {
      const pin = 'M29 36 Q17 50 20 83 Q21 96 45 96 L63 116 82 97 Q109 96 108 80 Q112 48 99 36 L95 24 33 24Z';
      paint(pin, '#fff5da', 16, '#fff5da');
      paint(pin, kind === 'note' ? '#9dc5b9' : '#365e4b');
      if (kind === 'note') {
        paint('M36 47 L83 40 91 80 42 86Z', '#fff5da', 4);
        paint('M50 58 L74 54 M53 69 L70 66', '#fff5da', 4.5, '#805743');
        paint('M24 20 Q60 11 103 18 L104 34 25 36Z', '#e85129', 13, '#fff5da');
        paint('M24 20 Q60 11 103 18 L104 34 25 36Z', '#dc4425');
        paint('M33 24 L59 21', '#ffc86a', 4, '#ffba78');
      } else {
        paint('M43 49 L36 82 47 82 55 50ZM77 52 L83 82 93 82 86 50Z', '#ffdc89', 3);
        paint('M29 40 L98 38 99 54 31 55Z', '#ffdc89', 3);
      }
    }
  }
  const mark = spriteFrom(textureFrom(paper));
  mark.sprite.name = kind;
  mark.sprite.renderOrder = kind === 'gleam' ? 13 : 12;
  return mark;
}

export interface Anchor { x: number; y: number; z: number; typeId?: NodeTypeId; pinned?: boolean; gum?: boolean }
export interface FieldGuide { note: Anchor | null; reading?: boolean; gleam: number; bench: Anchor | null }

interface NamedAnchor extends Anchor { text: string; reunion?: boolean }

interface IslandAnchor extends NamedAnchor { id: IslandId }

const distanceTo = (anchor: Anchor, origin: Anchor): number => Math.hypot(anchor.x - origin.x, anchor.y - origin.y, anchor.z - origin.z);
const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
/** 1 between `near` and `far`, fading to 0 over `soften` metres outside them. */
const band = (distance: number, near: number, far: number, soften: number): number =>
  clamp01((distance - near) / soften + 1) * clamp01((far - distance) / soften + 1);

/**
 * How strongly an island's name is drawn, 0 to 1. A name is only for an island on the crew's chart
 * (`islandCharted` in `sim/charted.ts`, the map's own rule): it shows on the frame the island is charted and
 * never before, however near. `shown` is the screen's rule (in the game, aboard or at the water's edge) and
 * `distance` the metres from the eye: a name stands between 90 m and 1,400 m.
 */
export function islandNameOpacity(charted: boolean, shown: boolean, distance: number): number {
  return charted && shown ? band(distance, 90, 1400, 40) : 0;
}

/** Share of the view's height each mark takes. */
const NAME_HEIGHT = 0.034;
const SURVIVOR_HEIGHT = 0.03;
const LOOT_HEIGHT = .035;
const SKETCH_LIMIT = 3;
const TIP_LIMIT = 2;
const LOOT_PASSES = ['pin', 'unique', 'supply'] as const;
export const LOOT_POOL = SKETCH_LIMIT + TIP_LIMIT;

export class Marks {
  private readonly projected = new THREE.Vector3();
  private readonly boots = new THREE.Vector3();
  private readonly hat = new THREE.Vector3();
  /** Drawn over the finished sheet by post.js. */
  readonly scene = new THREE.Scene();
  /**
   * A place's name tag is painted the first time its place is on the crew's map, never before (Luc's ruling on names:
   * no name until you have found the place; not even a texture of it waits in the scene). Null until then.
   */
  private readonly islands: { mark: Mark | null; anchor: IslandAnchor }[] = [];
  private readonly survivors: { mark: Mark; anchor: NamedAnchor }[] = [];
  private readonly loot: Mark[] = [];
  private readonly sketches = new Map<string, THREE.CanvasTexture>();
  private readonly occupied: { box: THREE.Box2; kind?: Sketch }[] = [];
  private used = 0;
  private readonly field: Partial<Record<'note' | 'bench' | 'gleam', Mark>> = {};

  constructor(islands: IslandAnchor[], survivors: NamedAnchor[]) {
    const add = (mark: Mark): Mark => {
      this.scene.add(mark.sprite);
      return mark;
    };
    for (const island of islands) this.islands.push({ mark: null, anchor: island });
    for (const survivor of survivors) this.survivors.push({ mark: add(nameTag(survivor.text)), anchor: survivor });
    const tip = this.drawing('tip');
    for (let index = 0; index < LOOT_POOL; index += 1) this.loot.push(add(spriteFrom(tip)));
  }

  private drawing(kind: Sketch, pinned = false): THREE.CanvasTexture {
    const key = pinned ? 'pin-' + kind : kind;
    let texture = this.sketches.get(key);
    if (!texture) {
      texture = lootSketch(kind, pinned);
      this.sketches.set(key, texture);
    }
    return texture;
  }

  private place(mark: Mark, anchor: Anchor, height: number, opacity: number, unit: number): void {
    const sprite = mark.sprite;
    sprite.visible = opacity > 0.02;
    if (!sprite.visible) return;
    sprite.position.set(anchor.x, anchor.y, anchor.z);
    sprite.scale.set(height * unit * mark.aspect, height * unit, 1);
    sprite.material.opacity = opacity;
  }

  // In projection a sprite grows upwards from its anchor. Measure both axes
  // in half screen heights so the same clearance works on a wide window.
  private reserve(x: number, bottom: number, halfWidth: number, height: number, kind?: Sketch): void {
    const slot = this.occupied[this.used] ??= { box: new THREE.Box2() };
    slot.box.min.set(x - halfWidth, bottom);
    slot.box.max.set(x + halfWidth, bottom + 2 * height);
    slot.kind = kind;
    this.used++;
  }

  private leaveRoom(mark: Mark, camera: THREE.PerspectiveCamera, height: number): void {
    if (!mark.sprite.visible || mark.sprite.material.opacity <= .02) return;
    const p = this.projected.copy(mark.sprite.position).project(camera);
    if (p.z >= -1 && p.z <= 1) this.reserve(p.x * camera.aspect, p.y, height * mark.aspect, height);
  }

  private lootOpacity(x: number, bottom: number, height: number, aspect: number, kind: Sketch, important: boolean): number {
    const top = bottom + 2 * height;
    // Fade out before the paper edge or the bottom of the compass.
    let gap = Math.min(aspect - Math.abs(x) - height, 1 + bottom, 1 - top);
    gap = Math.min(gap, Math.max(Math.abs(x) - .6 * aspect - height, .744 - top));
    for (let i = 0; i < this.used; i++) {
      const slot = this.occupied[i];
      const { min, max } = slot.box;
      // Let a cluster of the same supply read as one find. Distant tips
      // also yield a wider berth to nearby drawings.
      const extra = important ? 0 : slot.kind === kind ? .11 : kind === 'tip' ? .065 : 0;
      gap = Math.min(gap, Math.max(min.x - x - height, x - height - max.x, min.y - top, bottom - max.y) - extra);
    }
    return clamp01((gap - .026) / .046);
  }

  private placeLoot(
    camera: THREE.PerspectiveCamera, subject: Anchor, afloat: boolean, ready: readonly Anchor[],
    unit: number, note: Anchor | null | undefined,
  ): void {
    // Never pin a find on the far side of a clearing to the walker's back.
    const radius = afloat ? 0 : .46 * camera.projectionMatrix.elements[5] / Math.max(1, distanceTo(subject, camera.position)) + LOOT_HEIGHT;
    if (!afloat) {
      this.boots.set(subject.x, subject.y + .16, subject.z).project(camera);
      this.hat.set(subject.x, subject.y + 1.95, subject.z).project(camera);
    }
    let sketches = 0;
    let tips = 0;
    const far = afloat ? 62 : 45;
    // Prioritise deliberate pins, then one-off finds. Keep the same sprite
    // budget even with a full list of supplies on the field notes.
    for (const pass of LOOT_PASSES) {
      const important = pass !== 'supply';
      const pinned = pass === 'pin';
      const reach = pinned ? far + 8 : (afloat ? 28 : 23) + (important ? 8 : 0);
      for (const anchor of ready) {
        if (sketches + tips === LOOT_POOL) return;
        const type = anchor.typeId;
        const unique = type === 'message_bottle' || type === 'cache' || type === 'beacon_lamp' || type === 'wreck_buoy';
        if ((anchor.pinned ? 'pin' : unique ? 'unique' : 'supply') !== pass || (note && anchor.x === note.x && anchor.z === note.z)) continue;
        const distance = distanceTo(anchor, subject);
        const close = type !== undefined && distance <= reach;
        if (close ? sketches === SKETCH_LIMIT : tips === TIP_LIMIT) continue;
        let alpha = band(distance, 0, far, 8);
        if (alpha <= .02) continue;
        const p = this.projected.set(anchor.x, anchor.y, anchor.z).project(camera);
        if (!(p.z >= -1 && p.z <= 1) || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
        const x = p.x * camera.aspect;
        const fade = clamp01((distance - reach + 7) / 7);
        const height = pinned ? .052 : close ? LOOT_HEIGHT - .007 * fade : important ? .024 : .02;
        alpha *= close ? .98 - .14 * fade : important ? .89 : .78 - .28 * clamp01((distance - reach) / (far - reach));
        const kind = close ? anchor.gum ? 'gum' : SKETCH[type] : 'tip';
        alpha *= this.lootOpacity(x, p.y, height, camera.aspect, kind, important);
        if (!afloat && alpha > .02) {
          const t = clamp01((p.y - this.boots.y) / Math.max(.001, this.hat.y - this.boots.y));
          const dx = p.x - this.boots.x - (this.hat.x - this.boots.x) * t;
          const dy = p.y - this.boots.y - (this.hat.y - this.boots.y) * t;
          alpha *= clamp01((Math.hypot(dx * camera.aspect, dy) - radius) / .048);
        }
        if (alpha <= .02) continue;
        const mark = this.loot[sketches + tips];
        const name = pinned ? 'pin-' + kind : kind;
        if (mark.sprite.name !== name) {
          mark.sprite.name = name;
          mark.sprite.material.map = this.drawing(kind, pinned);
        }
        this.place(mark, anchor, height, alpha, unit);
        this.reserve(x, p.y, height, height, kind);
        if (close) sketches++;
        else tips++;
      }
    }
  }

  /**
   * Place every mark. `subject` is the player, `afloat` whether they are in
   * the canoe, `ready` the loot in reach of the eye, nearest first. `names` is false inland: the island
   * names are then not drawn (they are for the route ahead, aboard and at the water's edge). `charted` says
   * whether an island is on the crew's chart: one that is not has no name yet.
   */
  update(
    camera: THREE.PerspectiveCamera, subject: Anchor, afloat: boolean, ready: readonly Anchor[], show: boolean,
    names: boolean, charted: (islandId: IslandId) => boolean, guide?: FieldGuide, reunion = false,
  ): void {
    // A sprite that ignores distance is sized as if one metre away: this turns a share of the view's height into that size.
    const unit = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const from = camera.position;
    const showLoot = show && ready.length > 0;
    this.used = 0;
    for (const island of this.islands) {
      const { anchor } = island;
      if (!island.mark) {
        if (!charted(anchor.id)) continue;
        island.mark = nameTag(anchor.text);
        this.scene.add(island.mark.sprite);
      }
      const distance = distanceTo(anchor, from);
      const height = NAME_HEIGHT * (1.1 - 0.35 * clamp01(distance / 1500));
      this.place(island.mark, anchor, height, islandNameOpacity(charted(anchor.id), show && names, distance), unit);
      const sprite = island.mark.sprite;
      if (!sprite.visible) continue;
      // The compass occupies the upper middle of the page. Slide a name
      // just below its strip, then fade as its anchor leaves the sheet.
      const ndc = this.projected.copy(sprite.position).project(camera);
      const overlap = clamp01((0.6 + height * island.mark.aspect / camera.aspect - Math.abs(ndc.x)) / 0.08);
      const ceiling = 1 - 2 * (0.128 + height);
      if (overlap > 0 && ndc.y > ceiling && ndc.z < 1) {
        sprite.material.opacity *= 1 - overlap * clamp01((ndc.y - 0.86) / 0.14);
        ndc.y += (ceiling - ndc.y) * overlap;
        sprite.position.copy(ndc.unproject(camera));
      }
      if (showLoot) this.leaveRoom(island.mark, camera, height);
    }
    for (const { mark, anchor } of this.survivors) {
      this.place(mark, anchor, SURVIVOR_HEIGHT, show && (!anchor.reunion || reunion) ? band(distanceTo(anchor, subject), 0, 40, 6) : 0, unit);
      if (showLoot) this.leaveRoom(mark, camera, SURVIVOR_HEIGHT);
    }
    const note = guide?.note;
    for (const key of ['note', 'gleam', 'bench'] as const) {
      const anchor = key === 'bench' ? guide?.bench : guide?.reading ? null : note;
      let mark = this.field[key];
      if (!show || !anchor || (key === 'gleam' && !guide?.gleam)) {
        if (mark) mark.sprite.visible = false;
        continue;
      }
      if (!mark) {
        this.field[key] = mark = fieldMark(key);
        this.scene.add(mark.sprite);
      }
      const glint = guide?.gleam ?? 0;
      const size = key === 'bench' ? .053 : .046 + .019 * glint;
      this.place(mark, anchor, size, key === 'gleam' ? glint : .98, unit);
      if (showLoot && key !== 'gleam') this.leaveRoom(mark, camera, size);
    }
    for (const mark of this.loot) mark.sprite.visible = false;
    if (showLoot) this.placeLoot(camera, subject, afloat, ready, unit, note);
  }

  /** The places whose names are drawn right now, in the world table's order. */
  namesShown(): IslandId[] {
    return this.islands.filter(({ mark }) => mark?.sprite.visible).map(({ anchor }) => anchor.id);
  }

  /** The places whose name tags have been painted at all. */
  namesPainted(): IslandId[] {
    return this.islands.filter(({ mark }) => mark !== null).map(({ anchor }) => anchor.id);
  }

  dispose(): void {
    const maps = new Set<THREE.Texture>(this.sketches.values());
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Sprite)) return;
      if (object.material.map) maps.add(object.material.map);
      object.material.dispose();
    });
    for (const map of maps) map.dispose();
  }
}
