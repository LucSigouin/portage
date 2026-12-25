// Camp birds are drawn in centimetres, facing +z. The rig's root turns
// the anatomy and converts to metres once, including the painted surfaces.
import { T, K, sides, nextId, moved, oval, twig, sheet, shift } from './drawing.js';
import { plumage as wingSkin, tint as colour } from './plumage.js';
import { emitGrid, gridNormals, PAINTED, rgb, mixRgb, scaleRgb, ease } from '../animals/sculpt.ts';

import { bindSkin, smooth } from '../animals/rig.ts';

const jet = '#222139',
  chalk = '#fbf4df',
  night = '#172136';
// Each station fixes the dorsal and ventral silhouette independently.
// Each row gives half width, back z/y, breast z/y, in centimetres.
// The rings turn through the shoulder, neck and face to meet the bill.
// Keep the whole wash on one skinned surface, even while the bird calls.
function plumage(b, id, sections, paint, [shoulder, chin], grain, around = 20, kind = PAINTED.FUR) {
  const curve = (column) =>
    new T.CatmullRomCurve3(
      sections.map((row) => new T.Vector3(row[0], row[column + 1], row[column])),
      false,
      'catmullrom',
    );
  const top = curve(1),
    bottom = curve(3);
  const steps = 2 * (sections.length - 1);
  const frame = Array.from({ length: steps + 1 }, (_, i) => {
    const upper = top.getPoint(i / steps),
      lower = bottom.getPoint(i / steps);
    return { upper, lower, centre: lower.clone().lerp(upper, 0.5).setX(0) };
  });
  function cross(i, a) {
    const { upper, lower } = frame[i];
    return lower
      .clone()
      .lerp(upper, 0.5 + 0.5 * Math.sin(a))
      .setX(upper.x * Math.cos(a));
  }
  const local = [],
    positions = [],
    colours = [],
    tex = [],
    centres = [];
  const radius = Math.max(...sections.map((r) => r[0])) * 0.007;
  let along = 0;
  for (let i = 0; i <= steps; i++) {
    const surface = [],
      row = [],
      tones = [],
      uv = [];
    const centre = frame[i].centre.clone().applyMatrix4(b.root);
    if (i) along += centre.distanceTo(centres[i - 1]);
    centres.push(centre);
    for (let j = 0; j <= around; j++) {
      const a = (2 * Math.PI * j) / around;
      const p = cross(i, a);
      surface.push(p);
      row.push(p.clone().applyMatrix4(b.root));
      const h = Math.sin(a);
      const flick = 0.98 + 0.029 * Math.sin(4.3 * i + Math.sin(h * 20) * 3);
      tones.push(scaleRgb(paint(i * 0.5, h), flick));
      const across = radius * a;
      uv.push([grain * (along - 0.12 * h * radius), grain * (across + 0.26 * along * Math.cos(a))]);
    }
    local.push(surface);
    positions.push(row);
    colours.push(tones);
    tex.push(uv);
  }
  const normals = gridNormals(positions, true, centres);
  // The second factor keeps the upper back anchored while the bird bends.
  const weights = (_x, y, z) => ['body', 'head', smooth(shoulder, chin, y - 0.26 * z) * smooth(0, chin * 0.36, -z)];
  bindSkin(b, weights, () => {
    emitGrid(b, positions, normals, colours, tex, id, kind, b.seedRand(), true);
  });
  // Match the diagonal used by emitGrid. Feather tips deliberately lift
  // away from the breast. The roots and eyelids stay on the triangles.
  const at = (station, theta, amount = 0) => {
    const u = station * 2,
      v = ((((theta / (2 * Math.PI)) % 1) + 1) % 1) * around;
    const i = Math.floor(u),
      j = Math.floor(v),
      t = u - i,
      r = v - j;
    const p = (x, y) => local[i + x][j + y].clone();
    const skin =
      t + r <= 1
        ? p(0, 0)
            .multiplyScalar(1 - t - r)
            .addScaledVector(p(1, 0), t)
            .addScaledVector(p(0, 1), r)
        : p(1, 1)
            .multiplyScalar(t + r - 1)
            .addScaledVector(p(0, 1), 1 - t)
            .addScaledVector(p(1, 0), 1 - r);
    const centre = frame[i].centre.clone().lerp(frame[i + 1].centre, t);
    return skin.addScaledVector(skin.clone().sub(centre).normalize(), amount).toArray();
  };
  // In profile, interpolate depth on the outermost cheek triangle.
  const temple = (s, y, z, relief) => {
    let depth = 0;
    function sample(a, b, c) {
      const by = b.y - a.y,
        bz = b.z - a.z,
        cy = c.y - a.y,
        cz = c.z - a.z;
      const area = by * cz - bz * cy;
      if (Math.abs(area) < 1e-8) return;
      const u = ((y - a.y) * cz - (z - a.z) * cy) / area;
      const v = (by * (z - a.z) - bz * (y - a.y)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) depth = Math.max(depth, s * (a.x * (1 - u - v) + b.x * u + c.x * v));
    }
    for (let i = steps >> 1; i < steps; i++) {
      const row = local[i],
        next = local[i + 1];
      for (let j = 0; j < around; j++) {
        sample(row[j], row[j + 1], next[j]);
        sample(next[j], row[j + 1], next[j + 1]);
      }
    }
    if (depth === 0) throw Error('Camp bird eye outside face');
    return [s * (depth + relief), y, z];
  };
  return (draw) => bindSkin(b, weights, () => draw(at, temple));
}

// A dark lid and a sliver of reflected light below the pupil.
function eye(b, id, temple, s, y, z, r, iris, rim, q = 0.73) {
  const tint = colour(iris, '#221d28');
  const rings = [
    [1.16, 0.032, rgb(rim)],
    [1.03, 0.065, rgb(rim)],
    [0.883, 0.089, tint(0)],
    [q, 0.118, tint(0.15)],
    [q - 0.066, 0.124, rgb('#10101d')],
    [0, 0.177, rgb('#121423')],
  ];
  const n = 21;
  const points = rings.map(([radius, offset]) =>
    Array.from({ length: n + 1 }, (_, j) => {
      const a = (j * 2 * Math.PI) / n,
        dz = Math.cos(a) * r * radius;
      return temple(s, y + Math.sin(a) * r * radius * 0.86 - dz * 0.085, z + dz, offset * r);
    }),
  );
  for (let i = 0; i < points.length - 1; i++) {
    const band = new T.Color(...rings[i + 1][2]);
    const shadow = band.clone().multiplyScalar(0.42);
    sheet(b, points.slice(i, i + 2), (_, j) => (i === 1 && j < n / 2 ? shadow : band), id, K.PLAIN);
  }
  for (const [dy, dz, w, c] of [
    [0.24, 0.19, 0.173, '#fffdeb'],
    [-0.38, -0.28, 0.08, '#9ab8cc'],
  ])
    oval(b, c, temple(s, y + r * dy, z + r * dz, 0.168 * r), [0.6 * w * r, w * r, w * r], id, undefined, 6);
}

// The raven's forward bristles conceal the nares. Carry them down
// the sides of the bill in uneven tufts, following its arched section.
function bristles(b, id, s, temple) {
  for (let i = 0; i < 10; i++) {
    const end = 11.29 + .69 * Math.sin(i * 2.43) + .37 * Math.cos(i * 1.35 + s);
    const rows = [[0,.14], [.43,.11], [.72,.044], [1,.002]].map(([t, w]) =>
      sides.map(k => {
        const z = 9 + (end - 9) * (t - .43) / .57;
        const a = .067 + i * .156 + k * w + .085 * (1 - t);
        if (t < .5) {
          const y = 31.13 + 4.11 * Math.sin(a) + .077 * Math.cos(i * 1.87);
          const p = temple(s, y, t ? 23.72 + .11 * Math.cos(i * 2.7) : 22.49, t ? .32 : .012);
          return shift(p, 0, -33.21, t ? -14.76 : -15.12);
        }
        const lift = .16 * Math.sin(t * Math.PI) + .029 * Math.cos(i);
        const width = 3.91 - .305 * (z - 6.32);
        const height = 4.01 - .215 * Math.max(0, z - 8.4);
        return [s * (width + lift) * Math.cos(a), -2.02 - .04 * (z - 6.32) + (height + lift) * Math.sin(a), z];
      }));
    paintedVane(b, id, rows, night, i % 3 ? '#25354d' : '#324961',
      [.06, .27, .83, .54], [.49, 1]);
  }
}

// A shallow arc of rectrices. The centre pair overlap on top.
function gullTail(b, id) {
  for (let i = 0; i < 12; i++) {
    const f = (i - 5.5) / 5.5;
    const length = 20.86 - 2.56 * f * f + .274 * Math.sin(2.4 * i);
    const rows = [[0,.47],[.45,1],[.83,.98],[.969,.84],[1,.377]].map(([t,w]) =>
      [-1,0,1].map(j => {
        const x = (3.6 + 5.31 * t) * f + j * 1.39 * w;
        const arch = .3 * Math.sin(Math.PI * t) - .51 * Math.abs(j) * w;
        return [x, 22.39 + 2.89*t - .009*x*x + arch, -11.03 - length*t + j * f * .19];
      }));
    paintedVane(b, id, rows, '#7393af', '#fff9ea', [.33,.47,.66,.89,1], [.32,1,.72]);
  }
}

// Each feather catches light along the shaft. Use a separate
// brush frame for each vane so strokes follow the quill out to the tip.
function paintedVane(b, id, rows, shadow, light, along, across) {
  const tint = colour(shadow, light);
  const points = rows.map(row => row.map(p => new T.Vector3(...p).applyMatrix4(b.root)));
  const tones = rows.map((row, r) => row.map((_, c) => tint(along[r] * across[c])));
  const grain = points.map(row => {
    const alongShaft = row[1].distanceTo(points[0][1]) * 4.4;
    return row.map((p, j) => [alongShaft, (j - 1) * p.distanceTo(row[1]) * 5]);
  });
  emitGrid(b, points, gridNormals(points, false), tones, grain, id, PAINTED.FUR, b.seedRand());
}

// Lay the central pair over the others. The raven spreads its outer
// rectrices much wider, leaving a long wedge on the centreline.
function corvidTail(b, origin, jay) {
  const id = nextId();
  const width = jay ? 4.19 : 9.18;
  const fall = jay ? .074 : .192;
  const dark = jay ? '#22293d' : '#111a2b';
  const edge = jay ? '#9aa9b0' : '#354760';
  for (let i = -4; i <= 4; i++) {
    const k = i / 4;
    const span = jay ? 20.94 - 2.23 * Math.pow(Math.abs(k), 1.7) + .26 * Math.sin(i * 2.3) : 36.53 - 10.94 * Math.abs(k) + .27 * Math.sin(i * 2.1);
    const shape = jay ? [[0,.43], [.36,1], [.71,1], [.91,.98], [.979,.86], [1,.17]]
      : [[0,.44], [.36,.98], [.69,1], [.89,.89], [.977,.51], [1,.024]];
    const rows = shape.map(([t, w]) =>
      [-1, 0, 1].map((j) => {
        const x = width * (k * (.23 + .73 * t) + j * w * .209);
        if (!jay) {
          // Overlap the vanes at the rump. Sweep each quill outward,
          // keeping the two sides of the wedge below the long centre.
          const sweep = Math.sin(t * Math.PI);
          const across = x + 1.22 * k * sweep + .51 * Math.sin(i * 2.33) * t * t;
          const drop = (2.61 * (across / width) ** 2 + .58 * Math.abs(j) + .86 * Math.abs(k)) * t;
          return shift(origin, across, 1.88 * sweep - fall * span * t - drop - .51 * t ** 5,
            -span * t + w * (.48 * Math.abs(j) + 1.29 * j * k));
        }
        // A shallow arch closes the fan against the rump. Let the
        // outside vanes droop around the long, narrow middle pair.
        const bowed = x + .71 * k * Math.sin(t * Math.PI) + .19 * Math.sin(i * 2.71) * t;
        const drop = 1.53 * (bowed / width) ** 2 + .18 * Math.abs(k) + .16 * Math.abs(j);
        const y = .79 * Math.sin(t * Math.PI) - (fall * span + drop) * t;
        return shift(origin, bowed, y, -span * t + w * (.19 * Math.abs(j) + .45 * j * k));
      }),
    );
    if (jay) {
      paintedVane(b, id, rows, dark, i % 3 ? edge : '#8092a4',
        [.07, .12, .41, .23, .72, .91], i < 0 ? [.17, 1, .63] : [.63, 1, .17]);
    } else {
      const peak = .81 + .12 * Math.sin(1.92 * i);
      paintedVane(b, id, rows, dark, i % 3 ? edge : '#304461',
        [.13, .43, peak, .64, .49, .27], i < 0 ? [.23, 1, .47] : [.47, 1, .23]);
    }
  }
}

// The hallux points backwards and meets the perch opposite the three
// forward digits. Each pad settles on the same plane as the hooked tip.
function perchingToes(b, id, base, side, scale, jay) {
  for (const [across, reach] of [[-2.51, 3.61], [.26, 4.61], [2.88, 3.42], [-.42, -2.74]]) {
    const dx = across * side, length = Math.hypot(dx, reach);
    // Four contact points remain on the perch as each long raven
    // claw curves over its last pad and then back towards the foot.
    const profile = jay ? [
      [-.04, .51, .412, .422],
      [.35, .318, .301, .318],
      [.61, .371, .284, .283],
      [.85, .265, .278, .265],
      [1.014, .47, .167, .163],
      [1.147, .327, .091, .137],
      [1.186, .011, .012, .011],
    ] : [
      [-.034, .52, .41, .41],
      [.33, .34, .301, .34],
      [.61, .341, .304, .341],
      [.81, .424, .286, .281],
      [.976, .568, .178, .153],
      [1.083, .488, .126, .113],
      [1.149, .249, .067, .086],
      [1.153, .008, .009, .008],
    ];
    const rows = profile.map(([d, y, width, rise]) =>
      Array.from({ length: 5 }, (_, j) => {
        const a = j * Math.PI * .5;
        const bow = (jay ? .26 : .39) * Math.sin(Math.PI * d) * Math.sign(dx);
        const lateral = (width * Math.cos(a) + bow) / length;
        return [
          base[0] + scale * (dx * d + reach * lateral),
          scale * (y - rise * Math.sin(a)),
          base[2] + scale * (reach * d - dx * lateral),
        ];
      }),
    );
    const shade = colour('#171725', jay ? '#84727a' : '#595061');
    const points = rows.map(row => row.map(p => new T.Vector3(...p).applyMatrix4(b.root)));
    const bands = jay ? [.34, .67, .81, .65, .19, .13, .01] : [.55, .72, .92, .94, .36, .28, .11, .04];
    const tones = points.map((row, i) => row.map((_, j) =>
      shade(bands[i] * (j === 3 ? 1 : .54))));
    const tex = points.map(row => row.map(() => [0, 0]));
    emitGrid(b, points, gridNormals(points, true), tones, tex, id, K.PLAIN, b.seedRand());
  }
}

function feet(part, spread, height, webbed, scale, jay = false) {
  const joint = (s) => [s * spread, 0.54 * scale, s * (webbed ? 1.07 : 1.09) * scale];
  part('legs', 'body', [0, height, 0], (b) => {
    for (const s of sides) {
      const id = nextId(),
        base = joint(s);
      if (jay) {
        // Carry the down of the breeches to the top of the bare tarsus.
        // One connected contour through the backward bend of the hock.
        const rows = [
          [height, .74, .79, 1.33],
          [4.03, -.98, .98, .84],
          [3.47, -1.36, 1.02, .49],
          [3.19, -1.47, 1.02, .326],
          [2.97, -1.57, 1.02, .374],
          [2.61, -1.36, 1.03, .249],
          [1.43, -.73 + .51 * base[2], 1.02, .197],
          [.55, .85 * base[2] - .19, 1.01, .236],
          [base[1], base[2], 1, .251],
        ].map(([y, z, x, r]) => Array.from({ length: 7 }, (_, j) => {
          const theta = j * Math.PI / 3;
          return [base[0] * x + r * Math.cos(theta), y, z + r * Math.sin(theta)];
        }));
        const points = rows.map(row => row.map(p => new T.Vector3(...p).applyMatrix4(b.root)));
        const shade = colour('#1a1827', '#967e75');
        const ink = [.97, .85, .41, .15, .34, .28, .19, .36, .14];
        const tones = points.map((row, i) => row.map((_, j) =>
          shade(ink[i] * [.77, 1, .78, .57, .18, .36, .77][j])));
        const tex = points.map(row => row.map(() => [0, 0]));
        emitGrid(b, points, gridNormals(points, true), tones, tex, id, K.PLAIN, b.seedRand());
        continue;
      }
      if (!webbed) {
        // Overlap the bare shank with the last feathers of the thigh.
        // The upper leg stays in the flank as the foot swings ahead.
        const rows = [
          [height, 1.93, 2.79],
          [11.04, .34, 2.11],
          [8.26, -1.88, 1.29],
          [7.39, -2.64, .72],
          [6.65, -2.89, .81],
          [5.99, -2.67, .65],
          [3.44, -1.41 + .41 * base[2], .531],
          [1.21, .91 * base[2] - .33, .47],
          [base[1], base[2], .533],
        ].map(([y, z, r]) => Array.from({ length: 7 }, (_, j) => {
          const a = j * Math.PI / 3;
          return [base[0] + r * Math.cos(a), y, z + 1.23 * r * Math.sin(a)];
        }));
        const shank = s > 0 ? 'shankL' : 'shankR';
        bindSkin(b, (_, y) => ['legs', shank, smooth(.136, .013, y)], () => {
          sheet(b, rows, (i,j) => {
            if (i < 3) return j === 1 ? '#282b40' : '#1e2136';
            if (i === 3) return '#413843';
            return j === 1 ? '#565060' : i === 4 ? '#37303f' : '#313042';
          }, id, K.PLAIN);
        });
        continue;
      }
      const rows = [
        [height,1.21 + .4*s,.74,2.16],[12.74,.58*s,.9,1.74],[10.93,-1.01+.85*s,.957,.771],
        [8.33,-2.46+1.12*s,.96,.564],[7.44,-2.68+1.12*s,.961,.741],[6.75,-2.43+1.12*s,.967,.572],
        [3.21,base[2] - 1.12,.98,.455],[1.18,base[2] - .22,1,.487],
        [base[1],base[2],1,.593],
      ].map(([y,z,x,r]) => Array.from({length: 7}, (_,j) => {
        const a = j * Math.PI / 3;
        return [base[0]*x + r*Math.cos(a), y, z + 1.14*r*Math.sin(a)];
      }));
      const points = rows.map(row => row.map(p => new T.Vector3(...p).applyMatrix4(b.root)));
      const warm = colour('#8d4647','#ffc594');
      const tones = points.map((row,i) => row.map((_,j) => {
        if (i < 2) return rgb(i ? '#ded6c7' : chalk);
        return warm([0,0,.35,.53,.36,.48,.79,.68,.43][i] * [.59,1,.97,.61,.29,.41,.59][j]);
      }));
      const tex = points.map(row => row.map(() => [0,0]));
      emitGrid(b, points, gridNormals(points,true), tones, tex, id, K.PLAIN, b.seedRand());
    }
  });
  for (const s of sides) {
    const base = joint(s);
    if (!webbed && !jay) part(s > 0 ? 'shankL' : 'shankR', 'legs', base, () => {});
    part(s > 0 ? 'toesL' : 'toesR', 'legs', base, (b) => {
      const id = nextId();
      if (!webbed) return perchingToes(b, id, base, s, scale, jay);
      const toes = [-1,0,1].map(i => shift(base, 2.97 * i + .58 * s, -.237, i ? 4.53 - .28 * i * s : 6.43));
      const rim = [toes[0], shift(base,-1.17 + .49*s,-.418,4.97), toes[1],
        shift(base,1.56 + .49*s,-.418,4.88), toes[2]];
      const knuckle = rim.map(([x,,z], j) => [base[0]*.54 + .46*x, j % 2 ? .245 : .62, base[2]*.54 + .46*z]);
      // Round the thin scallop between each pair of digits. The web
      // drops toward the rock before turning up along the toes.
      const web = (row, dip) => row.flatMap((p, i) => {
        if (!i) return [p];
        const q = row[i - 1];
        return [[.5 * (q[0]+p[0]), .5 * (p[1]+q[1]) - .048, .5 * (p[2]+q[2]) - dip], p];
      });
      sheet(b, [web(rim.map((_,i) => shift(base, (i-2)*.18)), 0), web(knuckle, .109), web(rim, .37)],
        (i,j) => i ? ['#e99072', '#ffc099', '#ffc099', '#e99072'][j % 4] : '#cf725d', id, K.PLAIN);
      for (const [i,tip] of toes.entries()) {
        const rows = [[base,.46],[knuckle[i*2],.336],[tip,.288],
          [shift(tip,.23*(i-1),-.095,.409),.151],[shift(tip,.29*(i-1),-.322,.617),.016]]
          .map(([p,r]) => [shift(p,-r),shift(p,0,r),shift(p,r),shift(p,0,-r),shift(p,-r)]);
        sheet(b, rows, (k,j) => k > 1 ? '#653e3b' : j < 2 ? '#c2695b' : '#9b5550', id, K.PLAIN);
      }
      twig(b, base, shift(base,.46*s,-.446,-1.71),.418,.076,'#b76157',{id},4);
    });
  }
}

function jayCoverts(b, skin, side, k, id, hues) {
  // Overlap each row from the wrist towards the shoulder. Curve the
  // light edge around the tip instead of running stripes across the wing.
  for (let i = 0; i < 8; i++) {
    const angle = -1.08 + i * .311;
    const primary = -29.81 + i * .31 + .105 * i * i;
    const stagger = .67 * Math.cos(i * 1.94 + side);
    const end = -9.79 - i * 2.44 + i * i * .288 + stagger;
    const shoulder = -1.27 - i * 2.45 + i * i * .327 - stagger;
    const pen = (z, length, width, height, tone, edge) => {
      const rows = [[0, .065, -.064], [.153, .73, -.041], [.31, 1, .021],
        [.58, .87, .094], [1, .19, .227]];
      const strip = rows.map(([t, w, curve]) => [-1, 0, 1].map(j =>
        skin(side, k * (z + length * t), angle + curve + width * j * w,
          height + (j ? .29 : 1.09) - 2.3 * t * t).map(v => v / 1000)));
      paintedVane(b, id, strip, tone, edge,
        [.19, .94, .72, .61, .39], [.24, 1, .63]);
    };
    pen(end, shoulder - end + 4.51, .215, 1.31, hues[0], hues[i % 3 ? 3 : 4]);
    pen(shoulder, 9.19 - .16 * i - .43 * shoulder, .217, 2.04, hues[1], hues[i % 3 ? 4 : 5]);
    // Sweep individual primaries past the dark wing core. The
    // longest quills lie against the tail, the upper vanes fall short.
    const rows = [[0, .013], [.108, .67], [.32, .93], [.67, 1], [1, .47]];
    const quill = rows.map(([t, w]) => [-1, 0, 1].map(j => {
      const z = primary + (-8.9 - primary) * t;
      const a = angle + .224 * j * w;
      const start = -18.2;
      const p = skin(side, k * Math.max(z, start), a, j === 0 ? .89 : .26);
      if (z < start) {
        const f = (z - primary) / (start - primary);
        p[0] = side * (10.8 + 1.57 * i + 1.34 * j * w) * (1 - f) + p[0] * f;
        p[1] = (78.7 + 1.22 * i + 1.44 * j * w) * (1 - f) + p[1] * f;
        p[2] = z * k + 2.43 * j * w;
      }
      return p.map(v => v / 1000);
    }));
    paintedVane(b, id, quill, '#24283c', i % 3 ? '#666f81' : '#78899a',
      [.45, .83, .94, .72, .16], [.21, 1, .57]);
  }
}

// The raven's long folded hand sits on top of the tail. The primaries
// project beyond the wash and break the silhouette in shallow steps.
// Skin is sampled in millimetres, then returned to the metre brush.
function ravenWing(b, side, skin, id) {
  for (let i = 0; i < 7; i++) {
    const a = -.98 + .327 * i;
    const z = [-34.6, -33.77, -31.12, -29.38, -26.24, -24.47, -21.73][i];
    const y = [.156, .161, .176, .181, .194, .199, .215][i];
    const point = (u, angle, rise) => skin(side, 10 * u, angle, rise).map(v => v / 1000);
    const rows = [[0,.028], [.094,.52], [.32,.91], [.62,1], [.83,.91], [1,.39]].map(([t, w]) =>
      [-1, 0, 1].map(j => {
        const u = z + (-7 - z) * t;
        const angle = a + .243 * w * j;
        const ridge = j ? .32 : 1.64;
        if (u >= -18) return point(u, angle, ridge);
        const v = (u - z) / (-18 - z);
        const origin = point(-18, angle, ridge);
        const tip = [.01 * side * (1.84 + .36 * i + .76 * w * j), y + .008 * w * j];
        const sweep = Math.sin(v * Math.PI);
        return [
          tip[0] + (origin[0] - tip[0]) * v + side * .007 * sweep,
          tip[1] + (origin[1] - tip[1]) * v + (.012 - .00058 * i) * sweep,
          u * .01 + j * .009 * w * (1 - v),
        ];
      }));
    paintedVane(b, id, rows, '#131e31', i % 2 ? '#304768' : '#2a4059',
      [.41, .67, .96, .89, .58, .21], [.26, 1, .69]);

    // Taper the trailing vane to a dark scallop. Break the overlap
    // with short blue-green strokes where the shoulder turns to sky.
    const pen = (end, root, arc, lift, shadow, shine) => {
      const strip = [[0,.037], [.165,.78], [.36,1], [.63,.78], [1,.074]].map(([t,w]) =>
        [-1, 0, 1].map(j => point(end + t * (root - end),
          a + arc - .17 * (1 - t) + .185 * w * j, lift + (j ? 0 : 1.16) - 3.24 * t * t)));
      // Fade the centre of each feather into the mantle. The grain
      // follows the shaft even where the wing wraps around the breast.
      const wash = colour(shadow, shine);
      const points = strip.map(row => row.map(p => new T.Vector3(...p).applyMatrix4(b.root)));
      const tones = points.map((row, r) => row.map((_, j) =>
        wash([.03, .72, 1, .87, .61][r] * [.29, .91, .76][j])));
      const grain = points.map(row => row.map(p => [p.z * 4, (p.y - .18 * p.z) * 5]));
      emitGrid(b, points, gridNormals(points, false), tones, grain, id, PAINTED.FUR, b.seedRand());
    };
    const skip = .78 * Math.sin(i * 4.2 + side);
    const shoulder = -3.51 - i * 1.85 + i * i * .212 + skip;
    pen(-11.82 - i * 1.91 + i * i * .197 + skip, shoulder + 3.9, .037, 2.64,
      i % 3 ? '#19283f' : '#1e2b45', i % 2 ? '#354c67' : '#2d3e57');
    pen(shoulder, 4.91 - .34 * i, .157, 3.47,
      i % 2 ? '#253952' : '#293650', i % 3 ? '#3c586e' : '#415673');
  }
}

// The outer quills lie over the white tail. Project their tips
// past the rolled wing, then tuck the roots back under the coverts.
function gullPrimaries(b, s, skin, k, id) {
  for (let i = 0; i < 6; i++) {
    const end = [-31.9, -32.96, -32.11, -29.91, -27.6, -24.96][i];
    const angle = -.89 + i * .36;
    const offset = .022 * Math.sin(2.72 * i + .39 * s);
    const rows = [[0,.125],[.057,.63],[.114,.89],[.162,.97],[.253,1],[.59,.928],[.824,.73]].map(([t,w]) =>
      [-1, 0, 1].map(j => {
        const u = end + (-12.7 - end) * t;
        const a = angle + offset + j * w * .25;
        const p = skin(s, k * Math.max(-18.4, u), a, t > .75 ? -2.77 : j ? .48 : 1.55);
        if (u < -18.4) {
          const f = (u - end) / (-18.4 - end);
          const x = s * (15 + i * 3.6 + j * 6.61 * w);
          const y = 267 + i * 5.64 + j * 6.68 * w;
          p[0] = x + f * (p[0] - x);
          p[1] = y + f * (p[1] - y) + 4.81 * Math.sin(Math.PI * f);
          p[2] = u * k + j * 3.41 * w;
        }
        return p.map(v => v / 1000);
      }));
    // Ivory mirrors on the outer primaries trail off towards the shaft.
    // Keep the full vane below each patch to avoid a square cut in the tip.
    const mirror = i === 1 ? .94 : i === 2 ? .61 : .12;
    paintedVane(b, id, rows, i % 2 ? '#111e37' : '#18243c', '#fff9e9',
      [1, .88 - i * .072, .025, mirror, .046, .073, .045], [.18, 1, .53]);
  }
}

// Rows of remiges and a rounded shoulder fold away as a unit on takeoff.
function folded(part, name, y, scale, tilt, bodyId) {
  const gull = name === 'gull',
    jay = name === 'jay';
  const hues = gull
    ? ['#1e2b3e', '#38465a', '#829cb1', '#9cb3c8', '#c0d0da', chalk]
    : jay
      ? ['#282b40', '#414961', '#677689', '#788798', '#9babb6', '#bfbfb8']
      : ['#131a2c', '#1f2b41', '#253552', '#324662', '#405979', '#394c68'];
  part('fold', 'body', [0, y, 0], (b) => {
    // Shared plumage helpers take millimetres and write metres. Expand
    // them into the centimetre frame of the camp birds at the rig root.
    const root = b.root;
    b.root = root.clone().scale(new T.Vector3(100, 100, 100));
    try {
      for (const s of sides) {
        const id = bodyId ?? nextId(),
          k = scale * 10;
        const shade = colour(hues[0], hues[3]);
        // Sink the front of the folded carpal into the flank, leaving
        // the stepped remiges in relief towards the tail.
        const sections = gull ? [
          [-24.9, 0, 0, 3.03],
          [-22.2, 1.59, 1.74, 4.02],
          [-18.4, 2.27, 3.42, 5.91],
          [-7, 3.08, 5.58, 8.78],
          [1.5, 3.19, 5.96, 8.41],
          [5.53, 2.74, 5.47, 7.08],
          [8.98, 2.02, 3.55, 5.69],
          [12.5, 0, 0, 4.25],
        ] : !jay ? [
          [-23.4, 0, 0, 5.26],
          [-18, 2.39, 3.16, 6.72],
          [-10.6, 3.24, 5.2, 8.49],
          [-2.3, 3.76, 6.45, 8.69],
          [3.82, 3.53, 6.12, 8.27],
          [7.68, 2.18, 4.46, 7.61],
          [10.31, 0, 0, 6.37],
        ] : [
          [-24.66, 0, 0, 2.78],
          [-21.11, 1.25, 1.8, 4.48],
          [-17.3, 2.08, 3.49, 5.83],
          [-13.11, 2.8, 4.67, 7.21],
          [-8.6, 3.28, 5.68, 7.88],
          [-1, 3.64, 6.32, 8.18],
          [5.32, 2.69, 4.63, 6.96],
          [9.51, 1.41, 2.85, 6.22],
          [11.4, 0, 0, 5.97],
        ];
        const skin = wingSkin(
          b,
          sections.map(([z, w, h, x]) => [z * k, y * 10 + z * tilt * k, w * k, h * k, x * s * k]),
          (top, _, t) => shade(ease(0.11, 0.61, t) * (0.86 + 0.27 * top)),
          { id, sides: gull ? 12 : 10, steps: jay ? 1 : 2 },
        );
        if (name === 'raven') {
          ravenWing(b, s, skin, id);
          continue;
        }
        if (jay) {
          jayCoverts(b, skin, s, k, id, hues);
          continue;
        }
        gullPrimaries(b, s, skin, k, id);
        // The pale fringing is broad on the long inner tertials
        // and breaks into little grey crescents over the shoulder.
        for (let i = 0; i < 7; i++) {
          const a = -1.05 + i*.342;
          const stagger = Math.sin(i*4.2 + .49*s);
          const paint = (end, length, offset, height, base, shine, factors) => {
            const rows = [[0,.32],[.126,.86],[.537,1],[1,.48]].map(([t,w]) =>
              [-1,0,1].map(j => {
                const angle = a + offset + .067*Math.sin(t*Math.PI) - .16*t + j*w*.203;
                const z = end + t*length + j*.63*w*stagger + .54 * w * Math.abs(j);
                const p = skin(s, k*z, angle, height - 1.45*height*t*t + (j ? 0 : 1.57));
                return p.map(v => v/1000);
              }));
            // One edge falls in shadow under the next overlapping vane.
            paintedVane(b, id, rows, base, shine, factors, [.53,1,.816]);
          };
          paint(-12.41 - 3.93*i + .627*i*i + 1.15*stagger, 13.65, 0, 2.31,
            '#304964','#fffcee',[.96,.51+.16*stagger,.143,.19]);
          paint(-5.03 - 2.73*i + .42*i*i - .77*stagger, 12.9, .081, 3.74,
            '#405679',i % 2 ? '#d2dfe4' : '#bfcdd4',[.71,.461,.312,.271]);
          if (i < 2 || i === 6) continue;
          paint(.89 - 1.39*i + .216*i*i + .55*stagger, 9.6, .156, 4.72,
            '#617596','#c7dae0',[.73,.51,.27,.23]);
        }
      }
    } finally {
      b.root = root;
    }
  });
}
// The bill’s upper and lower edges share the same curved gape line.
// Keep the raven's lower mandible separate for the calling animation.
function bill(b, id, keys, upper, colour, crest) {
  const n = upper ? 12 : 8;
  sheet(
    b,
    keys.map(([z, y, w, h]) =>
      Array.from({ length: n + 1 }, (_, j) => {
        const a = (crest ? -1 : 1) * (j * 2 * Math.PI) / n,
          top = Math.sin(a) * (upper ? 1 : -1);
        return [w * Math.cos(a), y + (upper ? h : -h) * (top > 0 ? top : 0.07 * top), z];
      }),
    ),
    (_, j) => {
      if (!crest) return j < n / 2 === upper ? colour : jet;
      if ((j < n / 2) === upper) return jet;
      // Cool skylight along the culmen and a warmer plane beneath.
      return Math.abs(j + .5 - n * (upper ? .75 : .25)) < 1 ? crest : colour;
    },
    id,
    K.PLAIN,
  );
}

function jay(part) {
  const cap = '#282c3b',
    pale = '#fff5dd',
    bib = colour('#e3d2be', '#737989'),
    saddle = rgb('#4a576b');
  const id = nextId(),
    hood = colour(cap, pale);
  part('body', null, [0, 9, 0], (b) => {
    const marks = plumage(
      b,
      id,
      [
        [0, -10, 7.31, -10, 7.31],
        [2.51, -8, 9.96, -7, 5.52],
        [4.21, -5, 12.22, -3.9, 4.6],
        [5.31, -2.75, 13.53, .32, 3.98],
        [5.67, -.43, 14.16, 3.76, 4.21],
        [5.48, 1.11, 14.83, 6.47, 5.65],
        [5.02, 1.89, 16.3, 8.31, 7.96],
        [4.42, 3.15, 17.89, 8.88, 9.72],
        [4.34, 4.79, 18.86, 9.41, 11.32],
        [4.26, 6.56, 19.01, 9.88, 12.31],
        [3.74, 8.14, 18.68, 10.07, 13.05],
        [2.87, 9.38, 17.83, 10.43, 13.77],
        [1.77, 10.43, 16.42, 10.64, 14.27],
        [0, 10.97, 15.15, 10.97, 15.15],
      ],
      (t, h) => {
        // The dark hood curls round the ear but leaves the throat pearl white.
        const cheek = .87 * h + .66 * Math.exp(-11 * h * h);
        const face = hood(ease(7.12, 8.43, t - cheek));
        const mantle = mixRgb(bib(ease(-.84, .42, h)), saddle, ease(.39, .94, h));
        return mixRgb(mantle, face, ease(4.62, 7.64, t + 1.28 * h));
      },
      [0.101, 0.151],
      5.76,
      24,
    );
    marks((at, temple) => {
      for (const s of sides) {
        // The blue scapulars lie across the seam at the folded
        // shoulder. Offset the two banks on either side of the spine.
        for (let i = 0; i < 11; i++) {
          const a = .38 + .108 * i;
          const tip = 3.08 - .86 * Math.sin(a) + .49 * Math.cos(i * 3.82 + s);
          const strip = [[0, .001], [.44, .073], [1.21, .118], [2.03, .043]].map(([u, w]) =>
            sides.map(k => {
              const angle = a + w * k + u * .082;
              return at(tip + u, s > 0 ? angle : Math.PI - angle, .103 - u * .041);
            }));
          paintedVane(b, id, strip, '#323a50', i % 3 ? '#788ca0' : '#949da7',
            [.07, .72, .58, .19], [1, .56]);
        }
        // Break the edge of the hood with short, staggered washes.
        // Embed each root in the face, laying the tips over the nape.
        for (let i = 0; i < 20; i++) {
          const a = 1.46 - .115 * i;
          const edge = 7.46 + .82 * Math.sin(a) + .61 * Math.exp(-9 * a * a);
          const tip = edge - .17 - .28 * Math.cos(2.73 * i + s);
          const stroke = [[1.18, .013], [.75, .073], [.33, .049], [0, .002]].map(([u, w]) =>
            sides.map(k => {
              const angle = a + .13 * Math.sin(a * 1.7) * (1 - u) - .084 + w * k;
              return at(tip + u, s > 0 ? angle : Math.PI - angle, .089 - .021 * u);
            }));
          paintedVane(b, id, stroke, i === 11 ? '#302f42' : i > 13 ? '#91868a' : '#535261',
            i === 11 ? '#645664' : i % 4 === 0 ? '#d7d2c9' : '#fff5dc',
            [.9, .65, .37, .031], [.72, .91]);
        }
        // Warm white throat feathers part at the breast, merging
        // into the grey flanks. They follow the neck through a peck.
        for (let i = 0; i < 10; i++) {
          const a = -.32 - .127 * i;
          const tip = 5.98 - .73 * Math.cos(a * 1.72 + .37) + .32 * Math.cos(2.34 * i + s);
          const tuft = [[0, .002], [.33, .058], [.91, .072], [1.56, .008]].map(([u, w]) =>
            sides.map(k => {
              const angle = a - .14 * u + w * k;
              return at(tip + u, s > 0 ? angle : Math.PI - angle, .101 - u * .045);
            }));
          paintedVane(b, id, tuft, i < 4 ? '#6a6c78' : '#999397',
            i < 3 ? '#c5bcb7' : i % 3 ? '#f1e3d2' : '#fff0d8',
            [.12, .43, .74, .92], [.77, 1]);
        }
        // Fine accents follow the orbit, tapering into the nostril.
        for (const [y, z, w, tint] of [
          [16.49, 8.52, .124, '#efdcbd'],
          [16.31, 8.74, .079, '#fffbe5'],
          [16.03, 8.98, .073, '#a19a94'],
          [15.83, 9.18, .126, '#806f68'],
          [15.42, 8.9, .088, '#faf5df'],
          [15.19, 8.32, .102, '#fff5dc'],
        ]) {
          const line = [[0, .01], [.38, 1], [.75, .68], [1, .01]].map(([t, width]) =>
            sides.map(k => temple(s, y + (15.28 - y) * t + width * w * k,
              z + (10.33 - z) * t, .075)));
          paintedVane(b, id, line, '#a29587', tint, [.78, 1, .81, .45], [1, .91]);
        }
        // A narrow warm upper lid and pale flecks over the base of the bill.
        const rim = (s, y, z, offset) => temple(s, y, z, offset + .104);
        const lid = Array.from({ length: 11 }, (_, j) => {
          const a = j * Math.PI / 10;
          return [0, .09 * Math.sin(a)].map(w => {
            const dz = Math.cos(a) * (.774 + w);
            return rim(s, 15.91 + Math.sin(a) * (.658 + w) - dz * .085, 8.61 + dz, .045);
          });
        });
        sheet(b, lid, '#95785a', id, K.PLAIN);
        eye(b, id, rim, s, 15.91, 8.61, .67, '#76503c', '#2b232b', .781);
      }
    });
  });
  part('tail', 'body', [0, 9, -4], (b) => corvidTail(b, [0, 9, -4], true));
  feet(part, 1.98, 7.34, false, 0.538, true);
  folded(part, 'jay', 10.41, 0.537, 0.133, id);
  part('head', 'body', [0, 14, 6.39], (b) =>
    moved(b, [0, 15.44, 6.07], [0, 0, 0], () => {
      const billId = nextId();
      // Each station follows the gape. The upper ridge turns down
      // over the lower jaw at the very tip, like a short ink stroke.
      const profile = [
        [3.51, -.84, 1.14, .63, .46],
        [4.45, -.79, 1.11, .83, .63],
        [5.21, -.76, .86, .78, .55],
        [5.93, -.75, .61, .61, .39],
        [6.58, -.81, .36, .41, .22],
        [6.97, -.91, .16, .22, .086],
        [7.13, -1.06, .015, .03, .008],
      ];
      const section = [[0, 1], [.53, .82], [.91, .41], [1, .087], [.96, 0],
        [.89, -.19], [.53, -.81], [0, -1], [-.53, -.81], [-.89, -.19],
        [-.96, 0], [-1, .087], [-.91, .41], [-.53, .82], [0, 1]];
      const rows = profile.map(([z, y, w, top, jaw]) => section.map(([x, h]) =>
        [w * x, y + h * (h > 0 ? top : jaw), z]));
      paintedVane(b, billId, rows, '#121424', '#5a6c7d',
        [.19, .58, .95, 1, .71, .41, .04],
        [1, .57, .19, .07, 0, .39, .29, .19, .29, .39, 0, .07, .19, .57, 1]);
      for (const s of sides) {
        oval(b, '#101420', [s * .844, -.45, 5.09], [.087, .12, .27], billId, [.08, -.29 * s, 0], 5);
        for (let i = 0; i < 5; i++) {
          const a = .21 + .29 * i;
          const rows = [[4.19, .154], [4.87, .13], [5.38 - .11 * (i % 3), .006]].map(([z, w]) =>
            sides.map(k => [s * (1.15 - .252 * (z - 4.51)) * Math.cos(a + w * k),
              -.79 + .91 * Math.sin(a + w * k), z]));
          paintedVane(b, billId, rows, '#44404a', i % 2 ? '#d9ccaf' : '#eee4cf',
            [1, .65, .09], [.85, 1]);
        }
      }
    }),
  );
}

// A herring gull's narrow orbital ring follows the slant of the
// upper lid. Sample the cheek so the crescents travel with the head.
function gullEye(b, id, temple, s) {
  const cheek = (y, z, h) => temple(s, 33.79 + y - .139 * z, 20.09 + z, h);
  const steps = 15;
  const rings = [
    [1.72, 1.06, .036], [1.21, .939, .063], [1.048, .858, .101],
    [.941, .791, .145], [.471, .459, .182], [.001, .001, .224],
  ].map(([w, h, relief]) => Array.from({ length: steps + 1 }, (_, i) => {
    const a = i * 2 * Math.PI / steps;
    const sweep = Math.cos(a);
    const lid = smooth(.5, 1.25, w) * (.104 * sweep + .123 * sweep * sweep);
    return cheek(h * Math.sin(a) - lid, w * sweep + .083, relief);
  }));
  const bands = [
    ['#f0decb','#a2988b'], ['#d2632f','#963821'], ['#53322b','#372634'],
    ['#f6e3a9','#886034'], ['#252438','#141522'],
  ].map(([lo, hi]) => colour(lo, hi));
  sheet(b, rings, (i,j) => {
    const a = (j + .5) * 2 * Math.PI / steps;
    const shadow = .42 + .55 * Math.sin(a) + .083 * Math.sin(7 * a);
    return new T.Color(...bands[i](shadow));
  }, id, K.PLAIN);
  // The pale brow overhangs the eye and leaves a tapering umber
  // crease in the upper lid. Carry it all the way to the bill side.
  const brow = [[-1.78,.002,.09],[-1.21,.556,.29],[-.68,.749,.38],
    [-.13,.771,.427],[.44,.654,.42],[.971,.429,.29],[1.72,.012,.012]];
  sheet(b, brow.map(([z,y,h]) => [[0,.203],[.31,.215],[1,.108]].map(([t,r]) =>
    cheek(y + t * h, z, r))), (i,j) => j ? '#eee2cc' : i > 3 ? '#775442' : '#654437', id, K.PLAIN);
  const dot = [.01, .128].map(w => Array.from({length: 7}, (_, i) =>
    cheek(.214 + w * Math.sin(i * Math.PI / 3), .28 + w * Math.cos(i * Math.PI / 3), .254)));
  sheet(b, dot, '#fffbed', id, K.PLAIN);
  for (const [y,z,d,h,w,ink] of [
    [.46,-2.71,3.91,.45,.187,'#e2d8c3'], [.74,-2.23,3.74,.58,.23,'#fffae5'],
    [-.52,-3.89,3.32,.39,.211,'#bbb6af'], [-.91,-2.93,2.58,.17,.138,'#c6c1b5'],
    [-1.46,-2.39,3.64,.19,.157,'#fff9de'], [-1.01,1.01,2.13,.21,.117,'#c7ae84'],
    [1.37,-1.93,2.49,.26,.106,'#f7eedc'], [1.34,.43,2.34,-.69,.181,'#c7c2b6'],
    [1.52,.49,2.46,-.63,.091,'#fffae9'], [1.01,1.21,2.43,-.64,.116,'#e7dac3'],
  ]) {
    const rows = [[0,.01],[.38,1],[.72,.84],[1,.01]].map(([t,k]) =>
      sides.map(m => cheek(y + h * t + .26 * Math.sin(Math.PI * t) + k * w * m, z + d * t, .052)));
    sheet(b, rows, ink, id, K.PLAIN);
  }
}

function gull(part, id = nextId()) {
  const mantle = colour('#fff9e8', '#7996ae');
  part('body', null, [0, 20, 0], (b) => {
    bindSkin(b, x => ['fanL','fanR',smooth(-.111,.111,x)], () => gullTail(b, id));
    const marks = plumage(
      b,
      id,
      [
        [0, -22.6, 24, -22.6, 24],
        [4.16, -20.1, 26.47, -18, 19.62],
        [7.58, -13, 28.4, -10.8, 15.94],
        [9.2, -6, 29.3, -2.3, 12.71],
        [9.71, 1, 29.72, 6, 11.92],
        [9.21, 5.41, 29.41, 13.79, 13.98],
        [7.83, 8.67, 30.16, 18.37, 18.81],
        [6.31, 10.59, 31.43, 20.49, 23.03],
        [5.93, 11.13, 35.19, 20.8, 26.6],
        [6.53, 12.72, 37.84, 21.93, 28],
        [6.64, 16.16, 39.16, 22.76, 28.56],
        [6.23, 20.19, 39.05, 23.39, 29.16],
        [4.5, 22.92, 37.6, 24.37, 29.74],
        [2.46, 24.65, 34.09, 25.36, 30.2],
        [0, 25.8, 31.12, 25.8, 31.12],
      ],
      (t, h) => mantle(.074 * ease(-.41, -.99, h) + ease(-.09, .45, h) * ease(6.55, 4.05, t)),
      [0.214, 0.339],
      5.3,
      24,
    );
    marks((at, temple) => {
      for (const s of sides) {
        gullEye(b, id, temple, s);
      }
    });
  });
  feet(part, 4.17, 17, true, 1.11);
  folded(part, 'gull', 23.98, 1.049, -0.117, id);
  // Share one cutting edge. The gonys swells under the red spot
  // just before the tip of the upper bill curves over the lower.
  const beak = nextId();
  const edge = [
    [22.66, 30.43, 2.68, 2.73, 1.31],
    [24.32, 30.68, 2.33, 2.41, 1.41],
    [26.78, 30.53, 1.84, 1.96, 1.21],
    [28.68, 30.41, 1.59, 1.89, 1.17],
    [29.98, 30.31, 1.55, 2.07, 1.62],
    [31.17, 30.26, 1.37, 2.09, 1.68],
    [32.21, 30.04, 1.03, 1.88, .88],
    [32.82, 29.61, .74, 1.69, .23],
    [33.38, 29.07, .42, 1.49, .04],
    [33.87, 28.47, .052, .118, .01],
  ];
  part('head', 'body', [0, 30, 16], (b) => {
    bill(b, beak, edge, true, '#e89b2d', '#ffd753');
    // The back of the mouth bridges the opening jaw. Let the palate
    // own the upper edge and the mandible draw down the lower one.
    bindSkin(b, (_,y) => ['head','jaw',smooth(.307, .303, y)], () => {
      const lining = [30.8,30.63,30.52,30.36,30.21].map((y,i) =>
        [[-2,24.61],[-1.88,27.42],[-1.1,26.64],[0,26.21],[1.1,26.64],[1.88,27.42],[2,24.61]]
          .map(([x,z]) => [x,y,z - .31*x*x*Math.sin(i*Math.PI/4)]));
      sheet(b, lining, (i,j) => j === 0 || j === 5 ? '#ad5836' : i > 1 ? '#78353a' : '#452131', beak, K.PLAIN);
    });
    for (const s of sides) {
      sheet(b, edge.map(([z,y,w]) => [[s * (w + .031), y + .093, z], [s * (w + .032), y - .085, z]]),
        '#79402b', beak, K.PLAIN);
      sheet(b, edge.slice(1, 8).map(([z,y,w], i) =>
        [[s * w, y + .109, z], [s * w, y + (i < 4 ? .248 : .139), z]]), '#ffce68', beak, K.PLAIN);
      sheet(b, [[25.58,2.041,31.52],[26.14,1.947,31.61],[26.92,1.789,31.54],[27.78,1.686,31.35]]
        .map(([z,w,y],i) => [[s*w,y,z],[s*w,y+(i===1 || i===2 ? .114 : .011),z]]), '#ffdc70', beak, K.PLAIN);
      oval(b, '#8b4924', [s * 1.765, 31.33, 26.6], [.195, .167, .831], beak, [.084, -.155 * s, 0]);
    }
  });
  part('jaw', 'head', [0, 30.4, 22.67], (b) => {
    const lower = edge.slice(0, 8).map(([z,y,w,,h]) => [z, y - .083, .953 * w, h]);
    bill(b, beak, lower, false, '#e58c24', '#d5752a');
    sheet(b, [[25.81,30.64,1.24],[27.16,30.76,1.14],[28.84,30.58,.86],[30.61,30.41,.54],[31.48,30.32,.04]]
      .map(([z,y,w]) => [[-w,y-.11,z],[0,y,z],[w,y-.11,z]]), (i,j) => j ? '#b15f4c' : '#da8163', beak, K.PLAIN);
    for (const s of sides) {
      const rows = [[29.61,1.44,.57,.67],[30.03,1.49,.29,1.25],[30.91,1.35,.19,1.48],
        [31.64,1.116,.29,1.03],[31.99,.981,.37,.49]].map(([z,w,h,d]) =>
        [[s*w,30.25-h,z],[s*(w-.074),30.28-.5*(d+h),z],[s*w*.47,30.23-d,z]]);
      sheet(b, rows, (_,j) => j ? '#b8321f' : '#dc4223', beak, K.PLAIN);
    }
  });
}

// A low, hooded eye. Let the lower lid catch a thread of warm light
// and carry the brow back into the blue wash of the ear coverts.
function ravenEye(b, id, temple, side) {
  const point = (y, z, rise) => temple(side, 34.47 + y - .093 * z, 18.96 + z, rise);
  const rows = [
    [1.62, 1.07, .024],
    [1.21, .926, .117],
    [1.04, .84, .165],
    [.787, .704, .211],
    [.001, .001, .283],
  ].map(([w, h, rise]) => Array.from({ length: 17 }, (_, i) => {
    const a = i * Math.PI / 8;
    return point(h * Math.sin(a), w * Math.cos(a), rise);
  }));
  sheet(b, rows, (r, j) => {
    if (!r) return j < 8 ? '#10172a' : '#202e40';
    if (r === 1) return j < 8 ? '#101421' : '#2b2332';
    if (r === 2) return j < 8 ? '#291e29' : j < 11 ? '#533735' : '#76513b';
    return '#101220';
  }, id, K.PLAIN);
  const arc = (keys, ink, shine) => sheet(b, keys.map(([y, z, d, width]) =>
    [-1, 0, 1].map(k => point(y + width * k, z, d + (k ? 0 : .084)))),
    (_, c) => c ? shine : ink, id, K.PLAIN);
  arc([[.42, 2.3, .02, .02], [.9, .86, .15, .26], [1.18, -.49, .13, .27],
    [.98, -1.78, .081, .26], [.59, -4.14, .03, .01]], '#111a2c', '#2f465c');
  arc([[.03, -1.12, .08, .06], [-.04, -2.35, .051, .23], [-.72, -4.19, .04, .02]], '#162137', '#293b54');
  arc([[-1.12, .58, .029, .01], [-1.24, -.64, .07, .113], [-1.09, -2.36, .024, .02]], '#131d31', '#304157');
  arc([[-1.53, 2.08, .019, .02], [-1.67, -.13, .04, .229], [-2.14, -2.22, .04, .25],
    [-3.62, -4.72, .022, .01]], '#172235', '#20324b');
  arc([[-1.72, -1.24, .029, .03], [-1.92, -3.25, .066, .26],
    [-3.11, -5.96, .026, .013]], '#17253c', '#233651');
  arc([[-2.26, 1.79, .023, .034], [-2.48, -.47, .056, .23],
    [-3.38, -2.81, .035, .01]], '#182136', '#1d2a44');
  oval(b, '#fff9df', point(.28, .26, .263), [.097, .157, .19], id, undefined, 5);
  arc([[-.23, -.38, .276, .01], [-.32, -.26, .277, .054], [-.37, .06, .279, .008]], '#596982', '#7a889b');
}

// Long underfeathers curl back towards the keel. A broken row of
// shorter hackles rides over them, fanning apart on the downstroke.
function ravenRuff(b, at, id) {
  const weights = (_x, y, z) => ['body', 'ruff', smooth(.154, .319, y - .26 * z)];
  bindSkin(b, weights, () => {
    for (const upper of [false, true]) {
      const count = upper ? 5 : 6;
      for (let i = -count; i <= count; i++) {
        const wave = Math.sin(2.31 * i + (upper ? .89 : 0));
        const side = (i + (upper ? .42 : 0)) / count;
        const start = (upper ? 10.15 : 9.09) - .62 * Math.abs(side);
        const end = (upper ? 7.82 : 6.7) + .262 * wave + .337 * side * side;
        const loft = (upper ? 1.87 : 1.19) + .22 * Math.cos(4.7 * side) + .35 * wave;
        const rows = [[0,.069,-.16], [.34,.147,.06], [.64,.135,.61], [.84,.079,.91], [1,.004,.98]]
          .map(([t,w,height]) => [-1,0,1].map(k => {
            const theta = -Math.PI / 2 + side * (.83 + .24 * t) + w * k + wave * .08 * t * t;
            const p = at(start + (end - start) * t, theta, height * loft + (k ? 0 : 1.8 * w));
            return shift(p, .37 * wave * t, -.38 * t * t, .71 * Math.sin(t * Math.PI) * (1 - side * side));
          }));
        const ink = i % 2 ? '#161e32' : '#1f283e';
        const wash = upper ? i % 3 ? '#334961' : '#394d6c' : i % 2 ? '#303e55' : '#2d4257';
        const colourAt = colour(ink, wash);
        const points = rows.map(row => row.map(p => new T.Vector3(...p).applyMatrix4(b.root)));
        const tones = points.map((row, r) => row.map((_, j) =>
          colourAt([.17, .23, .96, .75, .24][r] * (j === 1 ? 1 : j === Number(side < 0) * 2 ? .22 : .7))));
        const grain = points.map(row => row.map(p => [p.y * 4.7, p.x * 6]));
        emitGrid(b, points, gridNormals(points, false), tones, grain, id, PAINTED.FUR, b.seedRand());
      }
    }
  });
}

function raven(part) {
  const base = colour('#222033', '#2e475d'),
    sheen = colour('#172137', '#405675');
  let throat, cheek;
  const iridescence = colour('#1d253a', '#314f60');
  const id = nextId();
  part('body', null, [0, 20, 0], (b) => {
    const marks = plumage(
      b,
      id,
      [
        [0, -22, 17.6, -22, 17.6],
        [4.83, -18, 22.5, -15.5, 14.42],
        [8.26, -12.5, 27.25, -8.71, 12.78],
        [9.74, -6.3, 30.4, -2.62, 11.64],
        [10.45, -.83, 32.44, 4.65, 10.9],
        [10.32, 2.43, 33.42, 10.77, 11.76],
        [9.53, 4.29, 34.58, 15.66, 14.82],
        [8.59, 5.66, 36.29, 18.28, 19.83],
        [7.59, 7.42, 38.43, 19.22, 24.78],
        [7.35, 10.29, 40.26, 20.56, 27.76],
        [7.26, 14.61, 40.87, 21.96, 28.84],
        [6.87, 18.08, 40.35, 23.51, 29.55],
        [5.51, 21.28, 38.52, 24.16, 30.09],
        [3.22, 23.49, 36.31, 24.84, 30.61],
        [0, 25.18, 32.54, 25.18, 32.54],
      ],
      (t, h) => {
        const coat = mixRgb(base(.47 + h * .47), sheen(ease(.11, 1, h)), ease(6, 9, t));
        const neck = Math.exp(-((t - 7.82) ** 2) * .51) * ease(-.76, -.05, h);
        return mixRgb(coat, iridescence(.83 - h * .3), neck * .62);
      },
      [0.215, 0.334],
      4.46,
      20,
      PAINTED.DOWN,
    );
    marks((at, temple) => {
      for (const s of sides) {
        ravenEye(b, id, temple, s);
      }
      // Narrow flicks of reflected sky follow the curve over the brow.
      for (const s of sides) {
        for (let i = 0; i < 2; i++) {
          const y = 36.63 + .87 * i;
          const z = 20.81 - 1.13 * i;
          const arc = [[0,.011], [.2,.136], [.42,.197], [.71,.13], [1,.006]].map(([t,w]) =>
            [-1,0,1].map(k => temple(s, y + k * w + .58 * Math.sin(Math.PI * t),
              z - t * (3.81 + .65 * i), .086 + (k ? 0 : .048))));
          paintedVane(b, id, arc, '#202f49', '#344864', [.21, .59, .91, .68, .41], [.39, 1, .7]);
        }
      }
      throat = at;
      cheek = temple;
    });
  });
  part('tail', 'body', [0, 20, -12], (b) => corvidTail(b, [0, 20, -12], false));
  feet(part, 4.14, 16, false, 1.28);
  folded(part, 'raven', 23.78, 1, .183, id);
  const head = (b, draw) => moved(b, [0, 33.21, 15.12], [0, 0, 0], draw);
  part('head', 'body', [0, 30, 15], (b) =>
    head(b, () => {
      // The cheek fades into the upper bill beneath the bristles.
      const beak = id;
      bill(
        b,
        beak,
        [
          [5, -2.02, 3.64, 3.93],
          [8.4, -2.06, 3.14, 3.96],
          [10.72, -2.18, 2.42, 3.64],
          [12.86, -2.31, 1.79, 2.97],
          [14.71, -2.56, 1.14, 2.18],
          [15.98, -2.91, .61, 1.39],
          [16.58, -3.22, .32, .76],
          [16.93, -3.92, .046, .058],
        ],
        true,
        '#242a3a',
        '#465368',
      );
      for (const s of sides) {
        bristles(b, id, s, cheek);
        // A narrow cutting edge and one interrupted glint above it.
        const edge = [[8.19, -2.09, 3.24], [10.72, -2.19, 2.48], [12.86, -2.31, 1.86],
          [14.71, -2.55, 1.18], [15.98, -2.94, .67], [16.58, -3.22, .34]];
        sheet(b, edge.map(([z, y, w]) => [[s * w, y + .097, z], [s * w, y - .146, z]]),
          '#131421', beak, K.PLAIN);
        sheet(b, edge.slice(1, 5).map(([z, y, w], i) => {
          const h = i === 1 || i === 2 ? .11 : .012;
          return [[s * w, y + .13, z], [s * w, y + .13 + h, z]];
        }), '#404559', beak, K.PLAIN);
      }
    }),
  );
  part('ruff', 'head', [0, 30, 19.8], (b) => ravenRuff(b, throat, id));
  part('jaw', 'head', [0, 31.1, 21], (b) =>
    head(b, () => {
      bill(
        b,
        nextId(),
        [
          [5, -2.13, 3.31, 1.74],
          [8.4, -2.17, 2.96, 1.81],
          [10.72, -2.29, 2.33, 1.66],
          [12.86, -2.42, 1.69, 1.22],
          [14.71, -2.66, 1.07, .74],
          [15.98, -2.98, .51, .31],
          [16.58, -3.22, .05, .05],
        ],
        false,
        '#313346',
        '#524b52',
      );
      // The dark tongue stays inside the lower mandible at rest.
      sheet(b, [[6, -2.05, .87], [8.1, -2.02, 1.47], [11.32, -2.25, .91], [13.53, -2.43, .21]]
        .map(([z, y, w]) => [[-w, y, z], [0, y + .083, z], [w, y, z]]),
        (r, c) => r === 0 ? '#371f2b' : c ? '#643744' : '#53303a', id, K.PLAIN);
    }),
  );
}
export { gull, jay, raven };
