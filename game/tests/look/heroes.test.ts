/**
 * The heroes (the crew and the canoe) are drawn apart from the world, at the
 * window's full size. These tests cover the parts that need no graphics card:
 * where a hero's window is on the screen, who the heroes are, and the two
 * material twins that let the world's passes shade each pixel once.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/index.ts';
import { canopyMaterial, inkMaterial, wearMaterials } from '../../src/look/b2/palette.js';
import { CanoeView } from '../../src/look/canoe.ts';
import { crewOf } from '../../src/look/crew.ts';
import { heroMargin, heroWindow, heroWindows } from '../../src/look/hero-windows.ts';

const WIDTH = 1920;
const HEIGHT = 1080;

function camera(): THREE.PerspectiveCamera {
  const view = new THREE.PerspectiveCamera(60, WIDTH / HEIGHT, 0.3, 1700);
  view.position.set(0, 0, 10);
  view.lookAt(0, 0, 0);
  view.updateMatrixWorld();
  return view;
}

function box(x: number, y: number, z: number, size = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
  mesh.position.set(x, y, z);
  mesh.updateMatrixWorld();
  return mesh;
}

describe('hero windows', () => {
  it('put a window round a hero, as many pixels wider as asked', () => {
    // A 1 m box, 10 m away, 60 degrees of view: its near face is 1 / (2 × 9.5 × tan 30°) of the screen's height.
    const tight = heroWindow(box(0, 0, 0), camera(), WIDTH, HEIGHT, 0)!;
    const facePixels = HEIGHT / (2 * 9.5 * Math.tan(Math.PI / 6));
    expect(tight.w).toBeGreaterThanOrEqual(Math.floor(facePixels));
    expect(tight.w).toBeLessThanOrEqual(Math.ceil(facePixels) + 2);
    expect(Math.abs(tight.x + tight.w / 2 - WIDTH / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(tight.y + tight.h / 2 - HEIGHT / 2)).toBeLessThanOrEqual(1);
    const wide = heroWindow(box(0, 0, 0), camera(), WIDTH, HEIGHT, 20)!;
    expect(wide).toEqual({ x: tight.x - 20, y: tight.y - 20, w: tight.w + 40, h: tight.h + 40 });
  });

  it('measure from the bottom left, and stay on the screen', () => {
    const high = heroWindow(box(0, 4, 0), camera(), WIDTH, HEIGHT, 0)!;
    expect(high.y).toBeGreaterThan(HEIGHT / 2);
    const corner = heroWindow(box(-9.6, 5.4, 0, 3), camera(), WIDTH, HEIGHT, 30)!;
    expect(corner.x).toBe(0);
    expect(corner.y + corner.h).toBe(HEIGHT);
  });

  it('give no window to a hero behind the camera, off the screen, or hidden', () => {
    expect(heroWindow(box(0, 0, 20), camera(), WIDTH, HEIGHT, 10)).toBeNull();
    expect(heroWindow(box(40, 0, 0), camera(), WIDTH, HEIGHT, 10)).toBeNull();
    const hidden = box(0, 0, 0);
    hidden.visible = false;
    expect(heroWindow(hidden, camera(), WIDTH, HEIGHT, 10)).toBeNull();
  });

  it('cut a hero the camera is inside of at the near plane, and fill the screen', () => {
    const around = heroWindow(box(0, 0, 10, 6), camera(), WIDTH, HEIGHT, 0)!;
    expect(around).toEqual({ x: 0, y: 0, w: WIDTH, h: HEIGHT });
    // Half behind the camera, to its left: a finite window on the left of the screen.
    const beside = heroWindow(box(-3, 0, 10, 4), camera(), WIDTH, HEIGHT, 0)!;
    expect(beside.x).toBe(0);
    expect(beside.w).toBeLessThan(WIDTH);
    expect(Number.isFinite(beside.w + beside.h)).toBe(true);
  });

  it('follow the parts that move: a child moved inside the hero widens its window', () => {
    const hero = new THREE.Group();
    const arm = box(0, 0, 0, 0.5);
    hero.add(box(0, 0, 0), arm);
    hero.updateMatrixWorld();
    const before = heroWindow(hero, camera(), WIDTH, HEIGHT, 0)!;
    arm.position.x = 2;
    hero.updateMatrixWorld();
    const after = heroWindow(hero, camera(), WIDTH, HEIGHT, 0)!;
    expect(after.x).toBe(before.x);
    expect(after.w).toBeGreaterThan(before.w + 100);
  });

  it('project the floats and mast at their own depths, keeping the pen margin on each side', () => {
    const view = camera();
    const stern = box(0, 0, 6, 0.6);
    const mast = box(0, 2.1, -1, 0.4);
    const port = box(-2, 0, 0);
    const starboard = box(2, 0, 0);
    const parts = [stern, mast, port, starboard];
    const canoe = new THREE.Group().add(...parts);
    const margin = heroMargin(HEIGHT);
    for (const angle of [0, 0.2, -0.4, 1.3]) {
      canoe.rotation.y = angle;
      canoe.updateMatrixWorld();
      const window = heroWindow(canoe, view, WIDTH, HEIGHT, margin)!;
      const pieces = parts.map((part) => heroWindow(part, view, WIDTH, HEIGHT, 0)!);
      expect(window.x).toBe(Math.min(...pieces.map((p) => p.x)) - margin);
      expect(window.y).toBe(Math.min(...pieces.map((p) => p.y)) - margin);
      expect(window.x + window.w).toBe(Math.max(...pieces.map((p) => p.x + p.w)) + margin);
      expect(window.y + window.h).toBe(Math.max(...pieces.map((p) => p.y + p.h)) + margin);
    }
  });

  it('include the exact near-plane cut of a part without stretching its neighbours toward the eye', () => {
    const view = camera();
    const crossing = box(0.07, 0, 9.7, 0.1);
    const back = box(-2, 0, 0);
    const behind = box(4, 0, 12);
    const hero = new THREE.Group().add(crossing, back, behind);
    hero.updateMatrixWorld();
    const window = heroWindow(hero, view, WIDTH, HEIGHT, 0)!;
    const edge = new THREE.Vector3(0.12, 0, 10 - view.near).project(view);
    expect(window.x + window.w).toBe(Math.ceil((edge.x + 1) * WIDTH / 2));
    expect(window.x).toBe(heroWindow(back, view, WIDTH, HEIGHT, 0)!.x);
  });

  it('join windows that overlap and keep apart those that do not', () => {
    const apart = heroWindows([box(-4, 0, 0), box(4, 0, 0)], camera(), WIDTH, HEIGHT, 10);
    expect(apart.length).toBe(2);
    const joined = heroWindows([box(-0.4, 0, 0), box(0.4, 0, 0), box(4, 0, 0)], camera(), WIDTH, HEIGHT, 10);
    expect(joined.length).toBe(2);
    const [left, right] = [heroWindow(box(-0.4, 0, 0), camera(), WIDTH, HEIGHT, 10)!, heroWindow(box(0.4, 0, 0), camera(), WIDTH, HEIGHT, 10)!];
    const both = joined.find((window) => window.x === left.x)!;
    expect(both.x + both.w).toBe(right.x + right.w);
    // No pixel belongs to two windows.
    for (const first of joined) for (const second of joined) {
      if (first !== second) expect(first.x + first.w <= second.x || second.x + second.w <= first.x || first.y + first.h <= second.y || second.y + second.h <= first.y).toBe(true);
    }
  });

  it('leave room for the pen: the margin covers its reach twice over, and grows with the window', () => {
    // At 1080p a hero's line or foam reaches under 7 pixels past its outline, and the pen there reads 7 further.
    expect(heroMargin(1080)).toBeGreaterThanOrEqual(14);
    expect(heroMargin(2160)).toBeGreaterThanOrEqual(2 * 14);
    expect(heroMargin(2160)).toBeLessThan(64);
  });
});

describe('who the heroes are', () => {
  const look = camera();

  it('the canoe with everyone aboard is one hero, and each person ashore is their own', () => {
    const afloat = createGame(7, { crew: 4 });
    const view = new CanoeView();
    view.sync(afloat, crewOf(afloat), 0, 0, true, true);
    expect(view.heroes()).toEqual([view.group]);
    // Four aboard: one hero, four figures in the hull, each at their own place.
    expect(view.figures().map((figure) => figure.seat)).toEqual([0, 1, 2, 3]);
    for (const figure of view.figures()) {
      let inside = false;
      view.group.traverse((object) => { if (object === view.figureOf(figure.id)) inside = true; });
      expect(inside).toBe(true);
    }
    expect(new Set(view.figures().map((figure) => figure.position[2].toFixed(2))).size).toBe(4);
    // Two of them step ashore: three heroes.
    for (const [player, dx] of [[afloat.players[2], 3], [afloat.players[3], 6]] as const) {
      Object.assign(player, { mode: 'foot', seat: null, position: { x: afloat.canoe.position.x + dx, y: 1, z: afloat.canoe.position.z } });
    }
    view.sync(afloat, crewOf(afloat), 0, 0, true, false);
    expect(view.heroes().length).toBe(3);
    expect(view.heroes()[0]).toBe(view.group);
    // The crew shrinks: the figures of those who left are hidden, so they get no window.
    afloat.players.length = 2;
    view.sync(afloat, crewOf(afloat), 0, 0, true, false);
    expect(view.figuresShown()).toBe(2);
    view.group.updateMatrixWorld();
    view.ashore.updateMatrixWorld();
    look.position.set(afloat.canoe.position.x, 6, afloat.canoe.position.z + 8);
    look.lookAt(afloat.canoe.position.x, 0, afloat.canoe.position.z);
    look.updateMatrixWorld();
    const windows = view.heroes().map((hero) => heroWindow(hero, look, WIDTH, HEIGHT, 0));
    expect(windows.filter((window) => window !== null).length).toBe(1);
  });

  it('the local figure is inside the canoe hero when aboard', () => {
    const afloat = createGame(7);
    const view = new CanoeView();
    view.sync(afloat, crewOf(afloat), 0, 0, true, true);
    let inside = false;
    view.group.traverse((object) => { if (object === view.localFigure()) inside = true; });
    expect(inside).toBe(true);
  });
});

describe('material twins', () => {
  it('only the mirror twin can discard, so the colour and ink passes shade each pixel once', () => {
    const mirror = inkMaterial.userData.mirror as THREE.ShaderMaterial;
    expect(inkMaterial.defines).toEqual({});
    expect(mirror.defines).toEqual({ MIRROR: 1 });
    expect(mirror.uniforms).toBe(inkMaterial.uniforms);
    // The same GLSL also draws cutaways, trails, animal tracks and foliage. Neither hero variant
    // defines those flags. Only omit entire, unbranched blocks that both compile out.
    const source = inkMaterial.fragmentShader
      .replace(/#ifdef (?:UNDERGROWTH|DEPOT|BOUGHS|TREELINE|TRAIL|ANIMAL)\n[^#]*#endif/g, '')
      .replace(/#if defined\((?:CUTAWAY|CANOPY)\) && !defined\(MIRROR\)\n[^#]*#endif/g, '');
    const guarded = source.slice(source.indexOf('#ifdef MIRROR'), source.indexOf('#endif', source.indexOf('#ifdef MIRROR')));
    expect(source.indexOf('#ifdef MIRROR')).toBeGreaterThan(0);
    expect(guarded).toContain('discard;');
    expect(source.split('discard;').length).toBe(guarded.split('discard;').length);
  });

  it('cuts only the part of a canopy between the eye and the walker, without shrinking the tree', () => {
    expect(canopyMaterial.defines).toEqual({ CANOPY: 1 });
    expect(canopyMaterial.userData.mirror.defines).toEqual({ CANOPY: 1, MIRROR: 1 });
    const mask = canopyMaterial.fragmentShader.match(/#if defined\(CANOPY\) && !defined\(MIRROR\)\n[^#]*#endif/)?.[0];
    expect(mask).toContain('vWorld - uWalker.xyz');
    expect(mask).toContain('discard;');
    expect(canopyMaterial.vertexShader).not.toContain('mix(wp.xyz, M[3].xyz, brush');
    // The same vertex source builds the low-bank trees and shrubs. Keep
    // the draw-distance fade, but never scale them as the camera passes.
    const plants = canopyMaterial.vertexShader.split('float coverage =')[1].split('vec3 brush =')[0];
    expect(plants).toContain('vec4 wp = M * vec4(stem, 1.);');
    expect(plants).not.toMatch(/stem\s*\*=\s*coverage|stem\.y\s*\*=\s*(?!\s*rise;)[^\s]/);
    expect(canopyMaterial.vertexShader).toContain('walkThrough ? 1. : 0., coverage)');
    expect(canopyMaterial.fragmentShader).toContain('if (hash12(texel) >= vInfo.w) discard;');
    expect(plants).toContain('walkThrough = uWalker.w > 0.');
    expect(canopyMaterial.vertexShader).not.toContain('tremble');
  });

  it('wearMaterials swaps every mesh to its twin and back', () => {
    const root = new THREE.Group();
    const plain = new THREE.Mesh(new THREE.BoxGeometry(), inkMaterial);
    const other = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    root.add(plain, new THREE.Group().add(other));
    wearMaterials(root, 'mirror');
    expect(plain.material).toBe(inkMaterial.userData.mirror);
    expect(other.material).toBeInstanceOf(THREE.MeshBasicMaterial);
    wearMaterials(root, 'plain');
    expect(plain.material).toBe(inkMaterial);
  });
});
