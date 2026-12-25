import { describe, expect, it } from 'vitest';
import { Matrix4, Ray, Vector3 } from 'three';
import { hareModel, poseForager, squirrelModel } from '../../src/look/animals/foragers.ts';
import { PAINTED } from '../../src/look/animals/sculpt.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';

for (const model of [hareModel(), squirrelModel()]) describe(model.name, () => {
  const skin = model.skin!;
  const point = new Vector3(), other = new Vector3();
  function placed(i: number, matrices: Matrix4[]) {
    const k = i * 3;
    point.fromArray(model.position,k).applyMatrix4(matrices[skin[k]]);
    if (skin[k+2]) {
      other.fromArray(model.position,k).applyMatrix4(matrices[skin[k+1]]);
      point.lerp(other,skin[k+2]);
    }
    return point;
  }
  const hare = model.name === 'hare';
  it('wears painted fur from the ears down to the feet', () => {
    const heights = model.partNames.map(() => -Infinity);
    const fur = new Set<string>();
    for (let i = 0; i < model.vertices; i++) {
      const part = skin[i*3];
      if (model.info[i * 4 + 2] === PAINTED.FUR) fur.add(model.partNames[part]);
      heights[part] = Math.max(heights[part],model.position[i * 3 + 1]);
    }
    expect(fur.size).toBe(model.partNames.length);
    expect(model.normal.every(Number.isFinite)).toBe(true);
    expect(model.tex.every(Number.isFinite)).toBe(true);
    const height = (name: string) => heights[model.partNames.indexOf(name)];
    for (const side of [-1,1]) {
      expect(height('ear' + side) - height('head')).toBeGreaterThan(hare ? .14 : .035);
    }
    if (!hare) expect(height('tail')).toBeGreaterThan(height('head') + .09);
  });

  it('keeps the painted surface facing out at the ear roots, hips and plume', () => {
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    const normal = new Vector3(), temp = new Vector3();
    let reversed = 0;
    for (let i = 0; i < model.vertices; i += 3) {
      if (model.info[i*4+2] !== PAINTED.FUR) continue;
      const start = i*3;
      a.fromArray(model.position,start);
      b.fromArray(model.position,start+3).sub(a);
      c.fromArray(model.position,start+6).sub(a);
      normal.fromArray(model.normal,start)
        .add(temp.fromArray(model.normal,start+3))
        .add(temp.fromArray(model.normal,start+6));
      // A collapsed cap has no area and contributes no light.
      if (b.cross(c).dot(normal) < 0) reversed++;
    }
    expect(reversed).toBe(0);
  });

  it('keeps both sides of every coat seam joined under the same joint weights', () => {
    const body = model.partNames.indexOf('body');
    const coat = model.info[0];
    const edges = new Map<string,number>();
    function key(i: number) {
      const k = 3 * i;
      return model.position.subarray(k,k+3).join(',') + '/' + skin.subarray(k,k+3).join(',');
    }
    for (let i = 0; i < model.vertices; i += 3) {
      if (model.part[i] !== body || model.info[4*i] !== coat) continue;
      const corners = [key(i),key(i+1),key(i+2)];
      for (let j = 0; j < 3; j++) {
        const a = corners[j], b = corners[(j+1)%3];
        const edge = a < b ? a + ':' + b : b + ':' + a;
        edges.set(edge,(edges.get(edge) ?? 0) + 1);
      }
    }
    expect(edges.size).toBeGreaterThan(0);
    expect(new Set(edges.values())).toEqual(new Set([2]));
  });

  it('plants the toes at rest and unfolds both hocks behind the rump in a bound', () => {
    const pose = new Pose(model);
    const matrices = model.partNames.map(() => new Matrix4());
    const data = new Float32Array(matrices.length * 16);
    const vertex = new Vector3();
    for (const side of [-1,1]) {
      const foot = pose.index('foot' + side);
      expect(model.parents[foot]).toBe(pose.index('hind' + side));
      let ground = Infinity, reach = -Infinity;
      poseForager(pose, { ...act(), gait: 1, t: .4 });
      writePose(pose, placement(), data, 0, matrices);
      for (let i = 0; i < model.vertices; i++) {
        if (skin[i*3] !== foot) continue;
        vertex.fromArray(model.position,i*3);
        ground = Math.min(ground, vertex.y);
        reach = Math.max(reach, placed(i,matrices).z);
      }
      expect(ground).toBeGreaterThan(-.001);
      expect(ground).toBeLessThan(.003);
      expect(reach).toBeGreaterThan(hare ? .24 : .14);
    }
  });

  if (hare) it('plants all four feet while grazing and reaches forward on takeoff', () => {
    const pose = new Pose(model);
    const matrices = model.partNames.map(() => new Matrix4());
    const data = new Float32Array(matrices.length * 16);
    const feet = ['paw1','paw-1','foot1','foot-1'].map(name => pose.index(name));
    const toes = feet.map(part => Array.from(model.part.keys()).filter(i => skin[3*i] === part));
    const stance = toes.map(() => new Vector3());
    for (let step = 0; step <= 12; step++) {
      const t = step * Math.PI / 126;
      poseForager(pose,{ ...act(), t, feed: 1, look: .21*Math.cos(21*t) });
      writePose(pose,placement(),data,0,matrices);
      toes.forEach((indices,j) => {
        const low = new Vector3(0,Infinity,0);
        for (const i of indices) {
          const p = placed(i,matrices);
          if (p.y < low.y) low.copy(p);
        }
        expect(low.y).toBeGreaterThanOrEqual(0);
        expect(low.y).toBeLessThan(.003);
        if (!step) stance[j].copy(low);
        expect(low.distanceTo(stance[j])).toBeLessThan(.001);
      });
    }
    poseForager(pose,{ ...act(), gait: 1, t: .5 });
    writePose(pose,placement(),data,0,matrices);
    const reach = toes.slice(0,2).map(indices => Math.min(...indices.map(i => placed(i,matrices).z)));
    expect(Math.min(...reach)).toBeLessThan(-.34);
    expect(Math.max(...reach)).toBeLessThan(-.25);
  });

  if (!hare) it('keeps squirrel fingers below the jaw while nibbling and looking aside', () => {
    const pose = new Pose(model);
    const data = new Float32Array(model.partNames.length * 16);
    const matrices = model.partNames.map(() => new Matrix4());
    const head = pose.index('head');
    const jaw: Vector3[][] = [];
    const fingers = new Map<string,number>();
    for (let i = 0; i < model.vertices; i++) {
      if (i % 3 === 0 && model.part[i] === head && model.info[i*4+2] === PAINTED.FUR) {
        jaw.push([0,1,2].map(j => new Vector3().fromArray(model.position,(i+j)*3)));
      }
      if (model.partNames[skin[i*3]].startsWith('paw')) fingers.set(model.position.subarray(i*3,i*3+3).join(','), i);
    }
    expect(jaw.length).toBeGreaterThan(0);
    expect(fingers.size).toBeGreaterThan(0);
    const ray = new Ray(new Vector3(), new Vector3(0,-1,0));
    const hit = new Vector3();
    for (const look of [-.21,0,.21]) for (const feed of [.5,.8,1]) {
      poseForager(pose, { ...act(), feed, look, t: Math.PI/42 });
      writePose(pose,placement(),data,0,matrices);
      const inverse = matrices[head].clone().invert();
      for (const i of fingers.values()) {
        ray.origin.copy(placed(i,matrices)).applyMatrix4(inverse);
        if (jaw.some(([a,b,c]) => ray.intersectTriangle(a,b,c,false,hit))) {
          throw new Error('Paw entered muzzle at feed ' + feed + ' and look ' + look);
        }
      }
    }
  });

  it('clears the ground through the feeding and bounding cycles', () => {
    const pose = new Pose(model);
    const data = new Float32Array(model.partNames.length * 16);
    const matrices = model.partNames.map(() => new Matrix4());
    const vertex = new Vector3();
    for (let step = 0; step <= 48; step++) {
      const t = step / 48;
      const hop = Math.sin(t * Math.PI) ** 2;
      for (const movement of [{ feed: t, t: Math.PI / 42 }, { lift: t }, { gait: .38 + .62 * hop, t }]) {
        poseForager(pose, { ...act(), ...movement });
        const y = 'gait' in movement ? hop * (hare ? .22 : .145) : 0;
        writePose(pose, { ...placement(), y }, data, 0, matrices);
        let bottom = Infinity, part = '';
        for (let i = 0; i < model.vertices; i++) {
          vertex.copy(placed(i,matrices));
          if (vertex.y < bottom) { bottom = vertex.y; part = model.partNames[skin[i*3]]; }
        }
        expect(bottom, part + " at step " + step).toBeGreaterThan(-.001);
      }
    }
  });
});
