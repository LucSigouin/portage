/**
 * The animals' material: the game's own wash-and-pen shader (`b2/palette.js`, `inkMaterial`), word for word, with one
 * change in the vertex stage: each vertex is moved by its part's matrix, read from a texture the frame writes
 * (`rig.ts`, `writePose`). So every animal on screen is one mesh and one draw call a pass, and every texture of the
 * look (the wash's blooms, the hatching, the pen's waver) rides on the animal, not on the world: `position` stays the
 * bind pose, as an instanced thing's does.
 *
 * Its twin for the mirrored pass is made the way `palette.js` makes every other (`userData.mirror`).
 *
 * And one addition in the colour stage, for the painted animals (`moose.ts`, `sculpt.ts`) and nothing else: two
 * material kinds of their own, fur (17) and antler (18). Fur is laid in soft blooms of warmer and cooler brown with
 * short brush strokes along the hair, dark between the locks and light on them, at two sizes that each fade before
 * they would turn to noise; antler is pale bone with long soft ridges. Both are modelled like a painting over the
 * game's three tones: a warm light side, a cool shade side eased into each other, the sky's cool caught along the
 * turned-away edge, and the pen's hatching lighter in their shade. Any other kind is drawn exactly as before.
 */
import * as THREE from 'three';
import { GU, inkMaterial } from '../b2/palette.js';

/** The line of the game's vertex shader the bone goes in front of, and the line the inputs go after. */
const WORLD_LINE = 'vec4 wp = M * vec4(position, 1.);';
const INPUT_LINE = 'in vec4 aInst;';

const BONE = /* glsl */ `
in float aBone;
uniform highp sampler2D tBones;
mat4 animalBone(){
  int row = int(aBone + .5);
  return mat4(texelFetch(tBones, ivec2(0, row), 0), texelFetch(tBones, ivec2(1, row), 0), texelFetch(tBones, ivec2(2, row), 0), texelFetch(tBones, ivec2(3, row), 0));
}`;

/** The game's vertex shader with the bone put in. Throws if the game's shader no longer has the two lines it hangs on. */
export function boneShader(source: string): string {
  if (!source.includes(WORLD_LINE) || !source.includes(INPUT_LINE)) throw new Error('animals: the game\'s vertex shader changed: look at material.ts');
  return source.replace(INPUT_LINE, `${INPUT_LINE}${BONE}`).replace(WORLD_LINE, `M = M * animalBone();\n  ${WORLD_LINE}`);
}

/** Rows of matrices the texture holds: one a part of every animal drawn. */
export const BONE_ROWS = 2048;

export function boneTexture(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Float32Array(BONE_ROWS * 4 * 4), 4, BONE_ROWS, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** The lines of the game's fragment shader the painted kinds hang on: each must be there exactly once. */
const PAINT_LINES = {
  functions: 'const vec3 INK = ',
  base: '  vec3 base = vColor;\n',
  detail: '  if (fine > 0.) base = drawDetail(int(vInfo.z + .5), base, vL, Lx, Ly, vec4(vL, vInfo.w), O.y, gOy, fine, px);',
  edge: '  float aa = fwidth(lit) * 1.5 + .004;',
  tones: '  c = mix(c, mix(base, uPaper, .2), bHi);',
  hatch: '  float hatch = (1. - bLo)',
} as const;

const PAINTED_FUNCTIONS = /* glsl */ `
uniform vec3 uSkyLow;
// The painted animals' surfaces. L: the fur's own frame (x along the hair, metres), s: the piece's seed.
vec3 paintedDetail(bool horn, vec3 base, vec3 L, vec3 Lx, vec3 Ly, float s, float fine){
  vec3 c = base;
  if (horn) {
    // antler: smooth pale bone, a little mottled, long soft ridges running out to the tines
    c *= .93 + .14 * vnoise(vec2(L.x * 6., L.y * 9.) + s * 13.);
    c = mix(c, c * .78, grainLines(L, Lx, Ly, s, .028, .25, .5, .003, .01) * .5 * fine);
    return c;
  }
  // fur: soft blooms of warmer and cooler brown, then the brush laid along the hair at two sizes
  float m1 = vnoise(vec2(L.x * 1.7, L.y * 2.3) + s * 17.);
  float m2 = vnoise(vec2(L.x * 5.3, L.y * 4.1) + s * 5. + 3.);
  c *= .9 + .2 * m1;
  c = mix(c, c * vec3(1.1, 1., .86), smoothstep(.5, .85, m2) * .55);
  float coarseD = grainLines(L, Lx, Ly, s, .04, .07, .4, .007, .12);
  float coarseL = grainLines(L, Lx, Ly, s + .37, .055, .06, .3, .0065, .12);
  float fineD = grainLines(L, Lx, Ly, s + .19, .014, .04, .55, .0024, .03);
  float fineL = grainLines(L, Lx, Ly, s + .61, .02, .036, .4, .0022, .03);
  float dark = max(coarseD * .32, fineD * .36) * fine;
  float light = max(coarseL * .26, fineL * .28) * fine;
  c = mix(c, c * .62, dark);
  c = mix(c, c * 1.32 + vec3(.03, .02, 0.), light);
  return c;
}
`;

const PAINTED_TONES = /* glsl */ `
  if (painted) {
    // painted modelling over the three tones: a cool shade side eased into a warm light side
    float g = smoothstep(-.5, .8, lit + wob);
    vec3 cool = base * mix(uShadowTint, vec3(1.), .35) * .95;
    vec3 warm = base * vec3(1.13, 1.04, .9);
    vec3 paintedC = mix(cool, warm, g);
    paintedC = mix(paintedC, warm * 1.12 + uPaper * .04, bHi * .5);
    // the sky's cool caught along the edge turned from the light
    float rim = pow(1. - abs(dot(n, normalize(cameraPosition - vWorld))), 3.) * (1. - bLo * .7);
    paintedC = mix(paintedC, uSkyLow * .55 + paintedC * .5, rim * .35);
    c = mix(c, paintedC, .78);
  }`;

/** The game's fragment shader with the painted kinds put in. Throws if the game's shader no longer has its lines. */
export function paintedShader(source: string): string {
  let out = source;
  for (const [name, line] of Object.entries(PAINT_LINES)) {
    if (out.split(line).length !== 2) throw new Error(`animals: the game's fragment shader changed (${name}): look at material.ts`);
  }
  out = out.replace(PAINT_LINES.functions, `${PAINTED_FUNCTIONS}${PAINT_LINES.functions}`);
  out = out.replace(PAINT_LINES.base, `${PAINT_LINES.base}  bool painted = vInfo.z > 16.5 && vInfo.z < 18.5;\n`);
  out = out.replace(PAINT_LINES.detail, `  if (painted) base = paintedDetail(vInfo.z > 17.5, base, vL, Lx, Ly, vInfo.w, fine);\n  else${PAINT_LINES.detail.slice(1)}`);
  out = out.replace(PAINT_LINES.edge, `${PAINT_LINES.edge.slice(0, -1)} + (painted ? .09 : 0.);`);
  out = out.replace(PAINT_LINES.tones, `${PAINT_LINES.tones}${PAINTED_TONES}`);
  out = out.replace(PAINT_LINES.hatch, '  float hatch = (painted ? .55 : 1.) * (1. - bLo)');
  // The animal shader uses material 17 for fur. The world uses it for pond foam.
  return '#define ANIMAL\n' + out;
}

/** A pair of materials, plain and mirrored, of these shaders and uniforms (as `palette.js` makes them). */
function pair(vertexShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  const fragmentShader = paintedShader(inkMaterial.fragmentShader);
  const [plain, mirror] = [{}, { MIRROR: 1 }].map((defines) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    defines,
    side: THREE.DoubleSide,
  }));
  plain.userData.mirror = mirror;
  mirror.userData.plain = plain;
  plain.addEventListener('dispose', () => mirror.dispose());
  return plain;
}

/** The animals' material in the game: bones in the vertex stage, the painted kinds in the colour stage. */
export function animalMaterial(bones: THREE.Texture): THREE.ShaderMaterial {
  return pair(boneShader(inkMaterial.vertexShader), { ...GU, tBones: { value: bones } });
}

let still: THREE.ShaderMaterial | null = null;
/** The same without bones, for an animal baked still (the viewer's): the game's material plus the painted kinds. */
export function stillAnimalMaterial(): THREE.ShaderMaterial {
  still ??= pair(inkMaterial.vertexShader, GU);
  return still;
}
