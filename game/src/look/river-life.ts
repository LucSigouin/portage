import * as THREE from 'three';
import { clamp01 } from '../data/river.ts';
import type { Reach } from '../data/river.ts';
import { drawPlane } from './bush-plane.ts';
import { MODELS } from './animals/index.ts';
import { mooseModel } from './animals/moose.ts';
import { illustratedModel } from './animals/illustrated.ts';
import { animalMaterial } from './animals/material.ts';
import { Pose, act, placement, writePose } from './animals/rig.ts';
import { bear, bird, trout } from './river-portraits.ts';
import { THIN } from './b2/geo.js';
import { floor, foam, part, pine, site } from './river-art.ts';
import type { Scene, Site } from './river-art.ts';

function animal(s: Scene, kind: 'moose' | 'beaver' | 'otter', pose = 'move', scale = 1) {
  const model = kind === 'moose' ? mooseModel(false) : (illustratedModel(kind) ?? MODELS[kind].build());
  const rig = new Pose(model),
    motion = act(),
    at = placement();
  const scratch = model.partNames.map(() => new THREE.Matrix4());
  const data = new Float32Array(model.parents.length * 16);
  const texture = new THREE.DataTexture(data, 4, model.parents.length, THREE.RGBAFormat, THREE.FloatType);
  const g = new THREE.BufferGeometry();
  for (const [key, buffer, size] of [
    ['position', model.position, 3],
    ['normal', model.normal, 3],
    ['aColor', model.color, 3],
    ['aInfo', model.info, 4],
    ['aTex', model.tex, 4],
    ['aBone', model.skin ?? model.part, model.skin ? 3 : 1],
  ] as const)
    g.setAttribute(key, new THREE.BufferAttribute(buffer, size));
  const mesh = new THREE.Mesh(g, animalMaterial(texture));
  g.addEventListener('dispose', () => {
    texture.dispose();
    mesh.material.dispose();
  });
  mesh.scale.setScalar(scale);
  s.animate.push((t) => {
    motion.t = t;
    motion.gait = 1;
    if (pose === 'feed') {
      const span = Math.min(t % 68, 68 - (t % 68));
      motion.feed = clamp01((span - 11) / 3) * (0.47 + 0.46 * Math.sin(t * 1.07));
      motion.gait = span < 12 ? 1 : 0;
      motion.extra = clamp01((0.27 - motion.feed) * 4);
      motion.look = 0.21 * Math.sin(t * 0.95);
    } else if (kind === 'beaver') {
      motion.feed = clamp01(((t % 18) - 11.32) * 0.93);
    } else if (kind === 'otter') {
      motion.lift = 0.18 + 0.16 * Math.sin(t * 2);
    } else motion.lift = 0.91;
    MODELS[kind].pose(rig, motion);
    writePose(rig, at, data, 0, scratch);
    texture.needsUpdate = true;
  });
  s.group.add(mesh);
  return mesh;
}

// A handful of bright droplets, each leaving the surface at a different angle.
function spray(s: Scene, x: number, z: number, phase: (t: number) => number) {
  const m = part(s, (b) => {
    for (let j = 0; j < 44; j++) {
      const a = b.rand() * Math.PI * 2,
        r = 0.16 + b.rand() * 0.76;
      b.sphere(
        0.008 + b.rand() * 0.018,
        '#def1e1',
        { pos: [Math.cos(a) * r, b.rand() * 0.64 + 0.18, Math.sin(a) * r], scale: [1, 1.85, 1], glow: 0.35, id: THIN },
        5,
      );
    }
  });
  s.animate.push((t) => {
    const f = phase(t);
    m.visible = f >= 0 && f < 1;
    if (!m.visible) return;
    m.position.set(x, -0.04 - 0.14 * f, z);
    m.scale.set(0.11 + f, 4 * f * (1 - f) + 0.01, 0.11 + f);
  });
}

function rings(s: Scene, x: number, z: number, phase: (t: number) => number) {
  const m = part(s, (b) => {
    for (let j = 0; j < 3; j++)
      b.torus(
        0.5 + j * 0.31,
        0.025,
        '#dffff7',
        { pos: [0, 0, 0], rot: [Math.PI * 0.5, 0, 0], id: THIN, glow: 0.4 },
        32,
      );
  });
  s.animate.push((t) => {
    const f = phase(t);
    m.visible = f > 0 && f < 1;
    m.position.set(x, 0.09 - 0.09 * f, z);
    m.scale.setScalar(0.2 + f * 2.45);
  });
}

export function wildlifeSites(marsh: Reach, cedar: Reach, snag: Reach, birch: Reach): Site[] {
  const crossing = { x: -215, z: 1126, angle: 0.571 };
  const ducks = { x: -396, z: 1243, angle: 0.549 };
  const fishing = { x: 365, z: 918, angle: 0.8 };
  const meadow = { x: 504, z: -272, angle: 1.842 + Math.PI };
  const drinking = { x: -96, z: 357, angle: 2.678 + Math.PI };
  const slide = { x: 320, z: 626, angle: 1.837 };
  return [
    site(
      'Moose crossing',
      crossing,
      (s) => {
        for (const i of [0, 1]) {
          const scale = i ? 0.59 : 1;
          const m = animal(s, 'moose', 'alert', scale);
          const wake = part(s, (b) => {
            for (let k = 0; k < 52; k++)
              foam(b, (k % 2 ? 1 : -1) * (0.46 + k * 0.034), 0.079, k * 0.14, 0.055 + b.rand() * 0.15);
          });
          s.animate.push((t) => {
            const f = t % 198,
              z = (f - 51) * 1.64 - i * 3.7,
              x = i ? 1.44 : 0;
            const ground = floor(crossing, x, z);
            m.visible = f < 113 && Math.abs(z) < 82;
            m.position.set(x, Math.max(ground, -1.43 * scale + 0.042 * Math.sin(t * 3 + i)), z);
            m.rotation.set(0.155 + 0.027 * Math.sin(t * 2), Math.PI, 0, 'YXZ');
            wake.position.set(x, 0, z);
            wake.rotation.y = Math.PI;
            wake.visible = m.visible && ground < -0.8;
          });
        }
      },
      105,
    ),
    site(
      'Morning drink',
      drinking,
      (s) => {
        const m = animal(s, 'moose', 'feed');
        rings(s, 0.43, 4.42, (t) =>
          m.visible && t % 68 > 14 && t % 68 < 53 ? ((t * 1.07 + 4.8) % (Math.PI * 2)) / 2.5 : -1,
        );
        s.animate.push((t) => {
          const f = t % 68,
            z = -8 + 11 * clamp01(Math.min(f, 68 - f) / 12);
          m.position.set(0, Math.max(-0.79, floor(drinking, 0, z) - 0.15 * clamp01(z / 3)), z);
          m.rotation.set(0, f > 56 ? 0 : 3.43, 0, 'YXZ');
          m.visible = t % 1440 < 660 || t % 1440 > 990;
        });
      },
      100,
    ),
    site(
      'The chase',
      slide,
      (s) => {
        for (const i of [0, 1]) {
          const m = animal(s, 'otter', 'move', 1.21);
          s.animate.push((t) => {
            const a = t * 0.59 - i * 0.73;
            m.position.set(5 * Math.sin(a), -0.096 + 0.117 * Math.sin(t * 3 - i), 12 + 2 * Math.cos(a));
            m.rotation.set(0.38 * Math.cos(t * 3 - i), Math.atan2(-5 * Math.cos(a), 2 * Math.sin(a)), 0, 'YXZ');
          });
        }
      },
      82,
    ),
    site(
      'Tail slap',
      marsh,
      (s) => {
        const m = animal(s, 'beaver', 'move', 1.38);

        s.animate.push((t) => {
          const f = t % 18;
          m.visible = f < 12.75;
          m.position.set(5, 0.005 - clamp01((f - 12) * 2), 14 + (12 - f) * 0.5);
        });
        spray(s, 5, 14.8, (t) => ((t % 18) - 12) / 0.68);
        rings(s, 5, 14.8, (t) => ((t % 18) - 12) / 3);
      },
      85,
    ),
    site('Black bear', meadow, (s) => bear(s, meadow), 100),
    site(
      'Flush',
      ducks,
      (s) => {
        const flock = Array.from({ length: 7 }, () => bird(s, 'duck'));
        let lift = -Infinity;
        s.animate.push((t, state) => {
          const p = state.canoe.position;
          if (Math.hypot(p.x - ducks.x, p.z - ducks.z) < 30 && t - lift > 48) lift = t;
          flock.forEach(({ g, flap }, i) => {
            const f = Math.max(0, t - lift - i * 0.11);
            const rise = f > 38 ? 0 : f;
            g.visible = f < 8 || f > 38;
            g.scale.setScalar(0.84);
            g.position.set(i * 1.39 - 4 + rise * 3, 0.092 + rise * rise * 0.79, Math.sin(i * 9) * 2 - rise * 6);
            g.rotation.y = -0.45;
            flap(rise ? Math.sin(t * 17 + i) * 1.04 : -1.16);
          });
        });
      },
      100,
    ),
    site(
      'Fishing eagle',
      fishing,
      (s) => {
        const { g, flap } = bird(s, 'eagle');
        g.scale.setScalar(1.45);
        s.animate.push((t) => {
          const a = t * 0.39,
            dip = Math.max(0, Math.cos(a)) ** 5;
          g.position.set(13 * Math.sin(a), 12.6 - dip * 12.16, 12 * (Math.cos(a) - 1));
          // Bank on the far turn and reach down over the water at the bottom of the dive.
          g.rotation.set(
            Math.atan(1.93 * Math.cos(a) ** 4 * Math.sin(a)) * dip,
            a - Math.PI / 2,
            0.49 * Math.cos(a),
            'YXZ',
          );
          flap(0.35 * dip + (0.14 + 0.42 * dip) * Math.sin((a - 0.39) * 18));
        });
        spray(s, 0, 0, (t) => ((t * 0.39) % (Math.PI * 2)) / 0.27);
        rings(s, 0, 0, (t) => ((t * 0.39) % (Math.PI * 2)) / 0.89);
      },
      115,
    ),
    site(
      'Brook trout',
      cedar,
      (s) => {
        const m = part(s, trout);
        s.animate.push((t) => {
          const f = t % 7;
          m.visible = f < 1;
          m.position.set(3 * f - 1.5, 4.9 * f * (1 - f) - 0.16, 11);
          m.rotation.z = Math.atan2(4.9 - 9.8 * f, 3);
          m.rotation.y = 0.31 * Math.sin(f * 23);
        });
        spray(s, 1.5, 11, (t) => ((t % 7) - 0.95) / 0.64);
        spray(s, -1.5, 11, (t) => (t % 7) / 0.61);
        rings(s, 1.5, 11, (t) => ((t % 7) - 0.93) / 2.88);
      },
      72,
    ),
    site('Geese', { x: -320, z: 297, angle: 0 }, (s) => {
      const flock = Array.from({ length: 11 }, () => bird(s, 'goose'));
      s.animate.push((t) =>
        flock.forEach(({ g, flap }, i) => {
          g.visible = t % 51 < 26;
          g.position.set(((t % 51) - 13) * 9 - Math.abs(i - 5) * 2.1, 16 + Math.sin(i), 3 * (i - 5));
          g.rotation.y = -Math.PI * 0.5;
          flap(0.68 * Math.sin(t * 6 + i));
        }),
      );
    }),
    site(
      'Bush flight',
      { x: 161, z: 976, angle: 0.219 },
      (s) => {
        const plane = part(s, drawPlane);
        const prop = part(s, (b) => b.box(0.13, 2.8, 0.066, '#432f25'));
        s.animate.push((t) => {
          const f = (t % 181) - 7;
          plane.visible = prop.visible = Math.abs(f) < 7;
          plane.position.set(f * 35, 13 + f * f * 0.87, 0);
          plane.rotation.set(f * 0.046, -Math.PI / 2, 0.18 * Math.sin(t * 1.4), 'YXZ');
          prop.position.set(0, 2.05, -4.55).applyQuaternion(plane.quaternion).add(plane.position);
          prop.quaternion.copy(plane.quaternion);
          prop.rotateZ(t * 58);
        });
      },
      210,
    ),
    site(
      'Falling pine',
      snag,
      (s) => {
        const trunk = part(s, (b) => pine(b, 0, 0, 0, 14, 0.8));
        // Begin a fall as a passing crew draws level. Keep the fallen tree down until they leave.
        let started = -Infinity;
        const spray = part(s, (b) => {
          for (let i = 0; i < 115; i++)
            b.sphere(
              0.06 + b.rand() * 0.11,
              '#d9ffff',
              { pos: [(b.rand() - 0.5) * 3, b.rand() * 3, 4 + b.rand() * 10], scale: [1, 2, 1], glow: 0.4, id: THIN },
              5,
            );
        });
        s.animate.push((t, state) => {
          const p = state.canoe.position;
          if (Math.hypot(p.x - snag.x, p.z - snag.z) > 64) started = -Infinity;
          else if (started === -Infinity && Math.hypot(p.x - snag.x, p.z - snag.z) < 38) started = t;
          const f = started === -Infinity ? 0 : t - started;
          trunk.rotation.x = Math.PI * 0.51 * clamp01(f / 3.4) ** 3;
          spray.visible = f > 3.28 && f < 4.54;
          spray.scale.y = Math.max(0.01, Math.sin((f - 3.28) * 2.49));
        });
      },
      130,
    ),
    site('Drifting light', birch, (s) => {
      const mist = part(
        s,
        (b) => {
          for (let i = -1; i <= 1; i++)
            b.sphere(1, '#ffefd1', { pos: [i * 10, 1.41, 3 + i * 2], scale: [11, 2, 5] }, 12);
        },
        38,
        true,
      );
      const shafts = part(
        s,
        (b) => {
          for (let i = -2; i <= 2; i++)
            b.sphere(
              1,
              '#ffefad',
              { pos: [i * 3, 6, 1.7], rot: [0, 0, -0.46], scale: [0.44 + b.rand() * 0.88, 10, 1.53], glow: 1 },
              10,
            );
        },
        19,
        true,
      );
      s.animate.push((t, state) => {
        shafts.visible = state.weather.kind === 'clear' && t % 1440 > 365 && t % 1440 < 1060;
        shafts.position.x = Math.sin(t * 0.14) * 2;
      });
      const leaves = part(s, (b) => {
        for (let i = 0; i < 214; i++) {
          const leaf = i % 3 === 0;
          b.sphere(
            leaf ? 0.09 : 0.026,
            leaf ? '#f8ab26' : '#fff3b3',
            {
              pos: [b.rand() * 34 - 17, leaf ? 0.11 : b.rand() * 7, b.rand() * 13],
              scale: leaf ? [1, 0.17, 0.62] : 1,
              id: THIN,
              glow: 0.61,
            },
            5,
          );
        }
      });
      s.animate.push((t, state) => {
        mist.visible = t % 1440 < 480 || state.weather.kind === 'fog';
        mist.position.x = 6 * Math.sin(t * 0.07);
        leaves.position.x = 4 * Math.sin(t * 0.19);
        leaves.position.z = Math.cos(t * 0.44);
      });
    }),
  ];
}
