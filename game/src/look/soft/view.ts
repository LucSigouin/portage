/**
 * The soft look on the real game (`?look=soft`): the old world view builds, culls and moves everything as it always
 * has (islands, nodes, canoe, crew, animals, pings, marks, lamps, the signal fire, the plane), and this one only
 * draws it differently. Lit colour instead of ink: three.js's own lights, soft shadows and fog, a soft sky, the water
 * worn by the old water mesh (the same wave sum, so the canoe floats on what is drawn), rain as streaks, lamps and
 * fires as real lights. Things with a Blender model are drawn as the model (`dress.ts`), the rest as their coded
 * shape in plain lit colour (`materials.ts`). It holds no rule and writes nothing to the state.
 */
import * as THREE from 'three';
import { selectTimeOfDay } from '../../sim/index.ts';
import type { CameraPose, FrameInfo } from '../../client/contracts.ts';
import type { GameState } from '../../sim/index.ts';
import { crewOf } from '../crew.ts';
import { atTheShore } from '../../client/viewmodels/shore.ts';
import { islandCharted } from '../../sim/index.ts';
import { NPCS, NPC_IDS } from '../../data/index.ts';
import { lampsOf, poolLamps, LAMP_SLOTS } from '../lamps.ts';
import { lampLight, LAMP_OFF } from './lamplight.ts';
import { forestForm, qualityAt, windowPixelRatio } from '../quality.ts';
import type { ForestForm } from '../quality.ts';
import { rainVelocity, wetFor } from '../weather.ts';
import { InkWashWorldView } from '../world-view.ts';
import type { LookProbe } from '../world-view.ts';
import type { Animals } from '../animals/index.ts';
import { SoftAnimals } from './animals.ts';
import { DenseLayer } from './dense.ts';
import { LINE_UNIFORM, SUBJECT_UNIFORM } from './materials.ts';
import { Dressing } from './dress.ts';
import { SoftFigures } from './figure.ts';
import { NIGHT_UNIFORM, nightWash, seeThrough, setWetGround, softSmoke, softSurface } from './materials.ts';
import type { ModelLibrary } from './models.ts';
import { softPalette } from './palette.ts';
import type { SoftPalette } from './palette.ts';
import { SoftRain } from './rain.ts';
import { SOFT_SETTINGS, mirrorDue, overBudget, pinnedTier, softTier } from './settings.ts';
import type { SoftSettings, SoftTier } from './settings.ts';
import { createSoftSky } from './sky.ts';
import type { SoftSky } from './sky.ts';
import { createSoftWater } from './water.ts';
import type { SoftWater } from './water.ts';


const colourOf = (target: THREE.Color, value: readonly [number, number, number]): THREE.Color => target.setRGB(value[0], value[1], value[2], THREE.SRGBColorSpace);

/** What the soft look adds to the probe. */
export interface SoftProbe {
  tier: SoftTier;
  triangles: number;
  drawCalls: number;
  budget: number;
  over: string | null;
  hour: number;
  night: number;
  lights: number;
  /** Materials the soft look found and left as they were, by name: what still draws in the old way. */
  kept: string[];
  /** Things drawn as models and as coded stand-ins (instances, by catalogue id), the model files in use, and load failures. */
  dressing: ReturnType<Dressing['report']>;
  figures: ReturnType<SoftFigures['report']>;
  /** The undergrowth: placed on every island, drawn now, and each kind as a model or coded. */
  dense: { placed: number; drawn: number; kinds: Record<string, string> };
  /** The animals as their models: kinds drawn as models, kinds left coded, each drawn one's state and clip. */
  animals: ReturnType<SoftAnimals['report']>;
  modelIds: string[];
  failures: string[];
}

/**
 * The fog wall's banks, see-through in the haze's colour, thinning to nothing at their own edges (where the eye looks
 * along the surface): a soft bank of mist, not a pale sheet with a hard rim.
 */
function softFogBank(): THREE.MeshBasicMaterial {
  const material = Object.assign(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false, fog: true }), { name: 'soft-fog-bank', userData: { soft: true } });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSoftNormal;\nvarying vec3 vSoftView;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vSoftNormal = normalize(normalMatrix * normal);\n  vSoftView = -mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSoftNormal;\nvarying vec3 vSoftView;')
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n  diffuseColor.a *= pow(abs(dot(normalize(vSoftNormal), normalize(vSoftView))), 1.6);');
  };
  return material;
}

export class SoftWorldView extends InkWashWorldView {
  private softSky: SoftSky | null = null;
  private softWater: SoftWater | null = null;
  private readonly softRain = new SoftRain();
  private readonly key = new THREE.DirectionalLight(0xffffff, 3);
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.5);
  private readonly lamps: THREE.PointLight[] = [];
  /**
   * The moon's fill: a cold, dim light from over the eye's shoulder, as strong as the night is deep, so a figure, the
   * canoe and the ground near them read at night whichever way the moon is (the old look keeps them pale at night).
   */
  private readonly moonFill = new THREE.DirectionalLight(0x8aa2e6, 0);
  private readonly fog = new THREE.FogExp2(0xcccccc, 0.001);
  private readonly mirrorCamera = new THREE.PerspectiveCamera();
  private mirrorTarget: THREE.WebGLRenderTarget | null = null;
  private readonly mirrorMatrix = new THREE.Matrix4();
  /** Where the eye was, and which way it looked, when the mirror was last drawn; null: the target holds no mirror yet. */
  private mirrorFrom: { position: THREE.Vector3; forward: THREE.Vector3 } | null = null;
  private readonly waterLevel = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02)];
  private softSettings: SoftSettings = SOFT_SETTINGS.full;
  private pinned: SoftTier | null = null;
  private palette: SoftPalette | null = null;
  private readonly kept = new Set<string>();
  private readonly rainShare = { value: 0 };
  private hour = 12;
  private lastTriangles = 0;
  private lastCalls = 0;
  private lampsLit = 0;

  private readonly dressing: Dressing;
  private readonly figures: SoftFigures;
  private readonly softAnimals: SoftAnimals;
  private readonly survivorRoots: THREE.Object3D[] = [];
  private dense: DenseLayer | null = null;
  /** True once the world is built and dressed: the bench waits for it before its first picture. */
  softReady = false;
  /** The fog wall's banks (`world/dressing.ts`, `fog_heap`), see-through in the haze's colour. */
  private readonly fogBanks = softFogBank();

  private readonly library: ModelLibrary;

  constructor(library: ModelLibrary) {
    super();
    this.library = library;
    this.dressing = new Dressing(library);
    this.figures = new SoftFigures(library);
    this.softAnimals = new SoftAnimals(library);
  }

  protected override makeRenderer(): THREE.WebGLRenderer {
    // The soft look draws straight to the canvas: it needs the canvas's own depth, and multisampling at full only (the
    // middle and light settings save their time there: the setting the game starts at decides, as a pin does).
    const startTier = softTier(this.graphics ?? null, 0, pinnedTier(new URLSearchParams(window.location.search).get('soft')));
    return new THREE.WebGLRenderer({ antialias: SOFT_SETTINGS[startTier].msaa, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
  }

  override mount(container: HTMLElement): void {
    this.pinned = pinnedTier(new URLSearchParams(window.location.search).get('soft'));
    super.mount(container);
    // The old look's palette turns colour management off page-wide (`b2/palette.js`); the soft look's lit colours need it.
    THREE.ColorManagement.enabled = true;
    const renderer = this.renderer!;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sky!.mesh.visible = false;
    const sky = createSoftSky();
    this.softSky = sky;
    const water = createSoftWater(this.water!.uniforms, this.rainShare);
    this.softWater = water;
    this.water!.mesh.material = water.material;
    this.water!.mesh.renderOrder = 5;
    this.scene.fog = this.fog;
    this.key.castShadow = true;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.05;
    this.key.shadow.radius = 1;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 600;
    for (let slot = 0; slot < LAMP_SLOTS; slot += 1) {
      // Set each frame by `lampLight`: a warm pool that falls off with the square of the distance.
      const lamp = new THREE.PointLight(0xff9a50, 0, 10, 2);
      lamp.castShadow = false;
      this.lamps.push(lamp);
      this.scene.add(lamp);
    }
    this.scene.add(sky.mesh, this.key, this.key.target, this.hemi, this.moonFill, this.moonFill.target, this.softRain.mesh);
    this.restyle();
    for (const island of this.islands) {
      this.dressing.dress(island.group);
      // The survivors stand in the island's group in the table's order (`buildIsland`): name each for its model.
      const npcIds = NPC_IDS.filter((npcId) => NPCS[npcId].islandId === island.definition.id);
      island.survivors.children.forEach((root, index) => {
        root.userData.npcId = npcIds[index];
        this.survivorRoots.push(root);
      });
    }
    this.dense = new DenseLayer(this.library, this.islands, this.scene);
    if (this.trees) this.dressing.dressForest(this.trees.near, this.trees.far);
    // The animals as their models, after the coded animals' mesh in the scene (it decides who is drawn, where, doing what).
    this.scene.add(this.softAnimals.attach((globalThis as { portageAnimals?: Animals }).portageAnimals ?? null, () => this.camera.position));
    this.softReady = true;
  }

  override sync(state: GameState, frame: FrameInfo): void {
    super.sync(state, frame);
    // The old look reads which nodes are used up every twelfth frame (`syncNodes`): the models follow on the same frame.
    if (this.frameCount % 12 === 1) this.dressing.refreshStates();
    const crew = crewOf(state);
    const exerting = (id: number): boolean => (crew.local.id === id ? crew.local : crew.others.find((player) => player.id === id))?.exerting === true;
    this.figures.syncCrew(this.canoe.figures(), (id) => this.canoe.figureOf(id), exerting, this.paintSeconds);
    this.figures.syncSurvivors(this.survivorRoots, this.paintSeconds);
  }

  /**
   * The soft look keeps the whole forest on every rung: its own settings thin it (`dress.ts`). The old look's last
   * rung trades it for the shore's stands, which would leave the bush bare in the soft picture.
   */
  protected override showForest(form: ForestForm): void {
    super.showForest(this.forestForced === 'stands' ? form : 'full');
  }

  /** Size everything for a rung: the ladder's own, or one the chip test is timing. The old look's pen buffers are never sized. */
  protected override applyQuality(rung = this.ladder.rung): void {
    const renderer = this.renderer;
    if (!renderer || !this.water) return;
    this.quality = qualityAt(this.ceiling, rung);
    this.softSettings = SOFT_SETTINGS[softTier(this.graphics, rung, this.pinned)];
    this.softAnimals.moveReach = this.softSettings.animalsMove;
    this.softAnimals.shadowReach = this.softSettings.shadowReach;
    this.showForest(forestForm(this.rendererName, this.quality.forest, this.forestForced));
    const ratio = Math.min(this.softSettings.pixelRatio, windowPixelRatio(this.width, this.height, this.pixelRatio))
      * (this.graphics?.renderScale ?? 1) * this.quality.resolution;
    renderer.setPixelRatio(Math.max(0.5, ratio));
    renderer.setSize(this.width, this.height, true);
    const canvas = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.canvasWidth = canvas.x;
    this.canvasHeight = canvas.y;
    const mirror = this.softSettings.mirror;
    if (mirror > 0) {
      const width = Math.max(64, Math.round(canvas.x * mirror));
      const height = Math.max(64, Math.round(canvas.y * mirror));
      if (!this.mirrorTarget) this.mirrorTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
      else this.mirrorTarget.setSize(width, height);
      this.mirrorFrom = null;
    } else {
      this.mirrorTarget?.dispose();
      this.mirrorTarget = null;
    }
    const shadow = this.softSettings.shadowMap;
    if (this.key.shadow.mapSize.x !== shadow) {
      this.key.shadow.mapSize.set(shadow, shadow);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  /** Every mesh in its soft material. New meshes (a built piece, a puff, a figure) are caught the frame they appear. */
  private restyle(): void {
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
      const material = mesh.material;
      // A model's chimney smoke (`models.ts` marks the part): soft see-through puffs, no shadow, never solid balls.
      if (material.userData.softSmoke && !material.userData.softSmokeDrawn) {
        mesh.material = softSmoke();
        mesh.castShadow = false;
        nightWash(mesh.material);
        return;
      }
      // Every soft surface takes the night's grey (`materials.ts`, NIGHT_FRAGMENT): the night reads blue, not green.
      if (material.userData.soft) nightWash(material);
      // A walk-on landmark's model (`dress.ts`, SOFT_SOLID): the subject's fade put back, the quarry's stone given beds.
      if (material.userData.soft && (material as THREE.ShaderMaterial).defines?.SOFT_SOLID && !material.userData.softSeeThrough && mesh.name.startsWith('model:landmark/')) {
        mesh.material = seeThrough(material as THREE.MeshStandardMaterial, mesh.name.startsWith('model:landmark/quarry_cut'));
        nightWash(mesh.material);
        return;
      }
      if (material.userData.soft || material.userData.softKept) return;
      // The fog wall's banks: soft and see-through in the haze's own colour, not a solid pale heap.
      if (mesh.name === 'fog_heap') {
        mesh.material = this.fogBanks;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.renderOrder = 2;
        return;
      }
      const soft = softSurface(material);
      if (soft) {
        mesh.material = soft;
        nightWash(soft);
        const terrain = (soft as THREE.MeshStandardMaterial).name === 'soft-terrain';
        mesh.receiveShadow = true;
        // The mainland forest is one mesh over hundreds of metres: in the shadow's pass it would be drawn whole.
        mesh.castShadow = !terrain && !this.inForest(mesh);
      } else {
        material.userData.softKept = true;
        this.kept.add(`${mesh.name || mesh.parent?.name || mesh.type}: ${material.name || material.type}`);
      }
    });
  }

  /** True for the mainland forest's meshes (`forest.ts`, the shore stands). */
  private inForest(object: THREE.Object3D): boolean {
    for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) {
      if (parent === this.trees?.group) return true;
    }
    return this.forest.some((stand) => stand.mesh === object);
  }

  /** The light, the sky, the fog and the water for this moment. */
  private light(eye: THREE.Vector3, subject: { x: number; y: number; z: number }): SoftPalette {
    const state = this.state!;
    this.hour = selectTimeOfDay(state).hour;
    const look = this.weather!;
    const palette = softPalette(this.hour, look);
    this.palette = palette;
    NIGHT_UNIFORM.value = palette.night;
    const renderer = this.renderer!;
    renderer.toneMappingExposure = palette.exposure;
    colourOf(this.fog.color, palette.haze);
    this.fogBanks.color.copy(this.fog.color);
    this.fog.density = palette.fogDensity;
    renderer.setClearColor(this.fog.color, 1);
    colourOf(this.key.color, palette.keyColour);
    this.key.intensity = palette.keyIntensity;
    colourOf(this.hemi.color, palette.hemiSky);
    colourOf(this.hemi.groundColor, palette.hemiGround);
    this.hemi.intensity = palette.hemiIntensity;
    // The shadow's square follows the subject, snapped to its own texels so its edges hold still as the eye moves.
    const reach = this.softSettings.shadowReach;
    const step = (reach * 2) / this.softSettings.shadowMap;
    const centreX = Math.round(subject.x / step) * step;
    const centreZ = Math.round(subject.z / step) * step;
    const [kx, ky, kz] = palette.key;
    this.key.target.position.set(centreX, subject.y, centreZ);
    this.key.position.set(centreX + kx * 300, subject.y + ky * 300, centreZ + kz * 300);
    this.key.target.updateMatrixWorld();
    const camera = this.key.shadow.camera;
    if (camera.right !== reach) {
      Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
      camera.updateProjectionMatrix();
    }
    this.key.castShadow = this.softSettings.shadowMap > 0 && palette.keyIntensity > 0.05;
    this.softSky!.update(palette, eye);
    setWetGround(wetFor(look));
    this.rainShare.value = look.rain;
    this.softRain.update(this.rainStrokes ? look.rain : 0, rainVelocity(look), eye, 0.35 + 0.65 * (1 - palette.night));
    // Lamps and fires: the nearest four throw real light, as much as the hour lets show.
    const lamps = lampsOf(state, this.stage === 'lobby' ? { lantern: null, firebox: null } : this.canoe.lights());
    const pools = poolLamps(lamps, subject.x, subject.z);
    let litCount = 0;
    this.lamps.forEach((light, slot) => {
      const lamp = pools[slot];
      const lit = lamp ? lampLight(lamp, palette.lampShare) : null;
      light.visible = lit !== null && lit.intensity > LAMP_OFF;
      if (!light.visible || !lamp || !lit) return;
      litCount += 1;
      light.position.set(lamp.position[0], lamp.position[1] + lit.lift, lamp.position[2]);
      light.color.setRGB(lit.colour[0], lit.colour[1], lit.colour[2], THREE.SRGBColorSpace);
      light.distance = lit.distance;
      light.decay = lit.decay;
      light.intensity = lit.intensity;
    });
    // The moon's fill, from behind and above the eye toward what it looks at, cold, only at night (and less in cloud).
    this.moonFill.intensity = palette.night * 0.45;
    this.moonFill.position.set(eye.x + (eye.x - subject.x) * 0.5, eye.y + 25, eye.z + (eye.z - subject.z) * 0.5);
    this.moonFill.target.position.set(subject.x, subject.y, subject.z);
    this.moonFill.target.updateMatrixWorld();
    this.moonFill.visible = palette.night > 0.02;
    this.lampsLit = litCount;
    return palette;
  }

  /** Whether this frame redraws the mirror (`settings.ts` `mirrorDue`): the middle setting draws it every second frame. */
  private mirrorWanted(camera: THREE.PerspectiveCamera): boolean {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const from = this.mirrorFrom;
    const due = mirrorDue(this.frameCount, this.softSettings.mirrorEvery, from === null,
      from ? from.position.distanceTo(camera.position) : 0, from ? from.forward.angleTo(forward) : 0);
    if (due) this.mirrorFrom = { position: camera.position.clone(), forward };
    return due;
  }

  /** The mirrored world for the water, from under the water's level. */
  private drawMirror(camera: THREE.PerspectiveCamera): void {
    const renderer = this.renderer!;
    const target = this.mirrorTarget;
    if (!target) return;
    const mirror = this.mirrorCamera;
    mirror.copy(camera, false);
    mirror.position.set(camera.position.x, -camera.position.y, camera.position.z);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    mirror.up.set(0, -1, 0);
    mirror.lookAt(mirror.position.x + forward.x, mirror.position.y - forward.y, mirror.position.z + forward.z);
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    this.mirrorMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    const hidden = [this.water!.mesh, this.softRain.mesh, this.glows.mesh, this.beams.mesh, ...(this.dense?.holders() ?? [])].filter((object) => object.visible);
    for (const object of hidden) object.visible = false;
    // The mirror sees far islands as bare ground, as the old look's does (`thinForMirror`).
    this.thinForMirror(true);
    renderer.clippingPlanes = this.waterLevel;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    this.softSky?.mirrorPass(true);
    renderer.render(this.scene, mirror);
    this.softSky?.mirrorPass(false);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    renderer.clippingPlanes = [];
    this.thinForMirror(false);
    for (const object of hidden) object.visible = true;
  }

  override render(pose: CameraPose): void {
    const { renderer, water, marks, state } = this;
    if (!renderer || !water || !marks || !state || !this.weather) return;
    const camera = this.camera;
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
    if (camera.fov !== pose.fieldOfView) {
      camera.fov = pose.fieldOfView;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    if (this.stallMilliseconds > 0) {
      const until = performance.now() + this.stallMilliseconds;
      while (performance.now() < until);
    }
    const subject = crewOf(state).local.position;
    if (this.cullDue || this.frameCount % 10 === 1) {
      this.cullDue = false;
      this.cull();
    }
    water.follow(camera, subject.x, subject.z);
    this.dressing.setReach(this.softSettings.full, this.softSettings.far, this.softSettings.forestAll, this.softSettings.forestKeep);
    this.dressing.update(camera.position);
    this.dense?.setReach(this.softSettings.under, this.softSettings.underShare);
    this.dense?.update(camera.position);
    const local = crewOf(state).local;
    marks.update(camera, subject, local.mode === 'canoe', this.ready, this.stage === 'game', atTheShore(local), (islandId) => islandCharted(state, islandId));
    this.restyle();
    renderer.info.reset();
    water.renderWake(renderer);
    const palette = this.light(camera.position, subject);
    // Where the followed one stands, chest high, in the eye's space: models between fade (`materials.ts`). Not in the mirror.
    camera.updateMatrixWorld();
    const subjectInEye = (): void => {
      SUBJECT_UNIFORM.value.set(subject.x, subject.y + 1.1, subject.z).applyMatrix4(camera.matrixWorldInverse);
      LINE_UNIFORM.value.set(camera.position.y, subject.y + 1.1);
    };
    const draw = (): void => {
      renderer.setRenderTarget(null);
      SUBJECT_UNIFORM.value.set(0, 0, 0);
      LINE_UNIFORM.value.set(-1e6, -1e6);
      if (this.mirrorTarget && this.mirrorWanted(camera)) this.drawMirror(camera);
      subjectInEye();
      this.softWater!.update(palette, this.mirrorTarget?.texture ?? null, this.mirrorTarget ? this.mirrorMatrix : null, this.fog.color, this.fog.density, this.lamps);
      renderer.setRenderTarget(null);
      renderer.clear(true, true, false);
      renderer.render(this.scene, camera);
      // The marks over everything, as the old look draws them: their own colours, no tone.
      const tone = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.clearDepth();
      renderer.render(marks.scene, camera);
      renderer.toneMapping = tone;
      this.lastTriangles = renderer.info.render.triangles;
      this.lastCalls = renderer.info.render.calls;
    };
    if (this.chipTestDue) this.startOnFittingRung(draw);
    else if (this.ladder.asking !== null) this.answerLadder(this.ladder.asking, draw);
    else return draw();
    renderer.info.reset();
    draw();
  }

  /** The soft look's own numbers. */
  softProbe(): SoftProbe {
    return {
      tier: this.softSettings.tier,
      triangles: this.lastTriangles,
      drawCalls: this.lastCalls,
      budget: this.softSettings.budget,
      over: overBudget(this.softSettings.tier, this.lastTriangles),
      hour: this.hour,
      night: this.palette?.night ?? 0,
      lights: this.lampsLit,
      kept: [...this.kept].sort(),
      dressing: this.dressing.report(),
      figures: this.figures.report(),
      dense: { placed: this.dense?.placedCount ?? 0, drawn: this.dense?.drawnCount ?? 0, kinds: Object.fromEntries(this.dense?.kinds ?? []) },
      animals: this.softAnimals.report(),
      modelIds: this.library.ids(),
      failures: [...this.library.failures],
    };
  }

  /** What the eye sees through a point of the screen (-1 to 1 each way): the meshes hit, nearest first. For the bench. */
  softPick(x: number, y: number): { name: string; parent: string; material: string; distance: number }[] {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    return ray.intersectObject(this.scene, true).slice(0, 6).map((hit) => {
      const material = (hit.object as THREE.Mesh).material as THREE.Material | undefined;
      return { name: hit.object.name || hit.object.type, parent: hit.object.parent?.name ?? '', material: `${material?.name ?? ''} ${material?.type ?? ''}`, distance: Math.round(hit.distance) };
    });
  }

  override probe(): LookProbe & { soft: SoftProbe } {
    return { ...super.probe(), soft: this.softProbe() };
  }

  override ladderNote(): string {
    return `rung ${this.ladder.rung} · soft ${this.softSettings.tier}`;
  }

  override dispose(): void {
    this.mirrorTarget?.dispose();
    this.mirrorTarget = null;
    super.dispose();
  }
}

