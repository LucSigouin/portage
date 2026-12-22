// Camp birds are drawn in centimetres,
// facing +z so both eyes can be set against the same profile.
import { K, sides, nextId, moved, loft, oval, twig, rod, sheet, shift } from './drawing.js';

const jet = '#232137',
  feather = '#e8e4d8',
  slate = '#6e8094',
  night = '#203345';
function eye(b, id, p, s, r, iris, large = false) {
  oval(b, iris, p, [r * 0.51, r, r], id, undefined, 12);
  const q = large ? 0.835 : 0.666;
  oval(b, '#181621', shift(p, s * r * 0.28, 0, r * 0.075), [r * 0.4, q * r, q * r], id, undefined, 10);
  oval(b, '#fffce5', shift(p, s * r * 0.635, r * 0.289, 0.307 * r), [r * 0.13, 0.205 * r, 0.205 * r], id, undefined, 6);
}
function feet(b, spread, height, webbed, scale = 1) {
  const orange = webbed ? '#d58455' : '#544650',
    claw = webbed ? '#bd6540' : jet;
  for (const s of sides) {
    const id = nextId(),
      x = s * spread,
      z = s * (webbed ? 1.59 : -1.49) * scale;
    const base = [x, 0.51 * scale, z];
    const joint = shift([x, height * 0.58, z - 1.87 * scale]);
    twig(b, [x * 0.82, height, 0.04], joint, 0.94 * scale, 0.61 * scale, orange, { id });
    oval(b, claw, joint, [0.77 * scale, 0.94 * scale, 0.77 * scale], id);
    twig(b, joint, base, 0.57 * scale, 0.41 * scale, orange, { id });
    const toes = [-1, 0, 1].map((i) => shift(base, (2.52 * i + 0.46 * s) * scale, -0.34 * scale, (5.5 - i * i * 1.21) * scale));
    if (webbed) sheet(b, [[shift(base, -0.47 * scale), base, shift(base, 0.47 * scale)], toes], '#f1a167', id, K.PLAIN);
    for (const tip of [...toes, shift(base, 0.28 * scale, -0.28 * scale, -2.21 * scale)]) {
      rod(b, [base, [(x + tip[0]) / 2, 0.48 * scale, (z + tip[2]) / 2], tip], 0.294 * scale, orange, id, K.PLAIN, 4);
      if (!webbed) twig(b, tip, shift(tip, 0, -0.16 * scale, (tip[2] > z ? 1 : -1) * scale), 0.31 * scale, 0.011, claw, { id });
    }
  }
}

// The fan is convex in profile. Long outer feathers carry past the wing.
function fan(b, origin, length, width, bend, palette) {
  const id = nextId();
  for (let i = -2; i <= 2; i++) {
    const d = (length - i * i * 0.081 * length) * 0.54;
    oval(
      b,
      palette[Math.abs(i) % palette.length],
      shift(origin, i * width * 0.297, -Math.sin(bend) * d - i * i * 0.045, -d),
      [width * 0.357, width * 0.131, d],
      id,
      [-bend, -i * 0.109, 0],
      9,
    );
  }
}

function gull(part) {
  const body = nextId(),
    down = '#fff8e8',
    bone = '#d5cbbd';
  part('body', null, [0, 20, 0], (b) => {
    fan(b, [0, 22.4, -7], 22.3, 7.32, -0.109, [down, feather]);
    oval(b, down, [0, 20, 0], [9.55, 9.33, 20.72], body, [0.124, 0, 0], 16);
    loft(
      b,
      down,
      [
        [13.2, 4.5, 6.7, 9.9],
        [19.2, 8.53, 8.76, 11.47],
        [24.1, 7.78, 7.44, 14.17],
        [29.5, 6.77, 6.1, 15.73],
        [34.7, 5.64, 5.75, 16.11],
      ],
      { id: body, kind: K.PLAIN },
    );
    oval(b, '#a3b6c2', [0, 24.28, -3.9], [9.38, 6.17, 17], body, [0.041, 0, 0], 14);
    for (const s of sides) {
      oval(b, bone, [s * 3.6, 13.71, 0.05], [2.55, 3.27, 3.5], body);
    }
  });
  part('legs', 'body', [0, 17, 0], (b) => feet(b, 3.67, 17, true, 1.11));
  part('fold', 'body', [0, 23, 0], (b) => {
    for (const s of sides) {
      const wing = nextId();
      oval(b, slate, [s * 6.93, 22.98, -4.8], [3.47, 6.55, 16.98], wing, [0.104, 0.14 * s, 0], 14);
      for (let i = 0; i < 3; i++) {
        const z = -20.2 + i * 3.87,
          y = 25.5 - i * 1.53,
          x = 4.398 + i * 1.725;
        oval(b, '#263144', [s * x, y, z], [1.82, 1.98, 11.84], wing, [0.161, 0.29 * s, 0.09], 10);
        oval(b, down, [s * (x - 0.78), y + 0.88, z - 7.67], [0.79, 1.01, 1.77], wing, [0.07, 0.3 * s, 0]);
      }
      for (let i = 0; i < 5; i++) {
        const x = 10.067 - i * 0.31,
          z = -1.71 - i * 1.79,
          y = 19.12 + i * 1.98;
        oval(b, down, [s * x, y, z], [1.06, 1.62, 8.68], wing, [0.153, s * 0.208, 0]);
        oval(b, i % 2 ? '#a3b6c4' : '#acbfcc', [s * (x + 0.063), y + 0.57, z + 1.64], [1.23, 1.79, 8.34], wing, [0.142, s * 0.208, 0]);
      }
      oval(b, '#afc1ce', [s * 9.075, 24.03, 1.14], [2.773, 4.86, 10.86], wing, [0.061, s * 0.079, 0], 13);
    }
  });
  part('head', 'body', [0, 30, 16], (b) => {
    moved(b, [0, 32.2, 16.8], [-0.041, -0.168, 0.04], () => {
      const face = oval(b, down, [0, 0, 0], [7.21, 7.23, 8.71], undefined, undefined, 16);
      const bill = nextId();
      for (const s of sides) {
        eye(b, face, [s * 6.46, 0.84, 3.24], s, 1.594, '#dc902c');
        oval(b, bone, [s * 6.46, 2.58, 2.43], [0.228, 0.195, 2.27], face, [0.058, -s * 0.369, 0]);
      }
      moved(b, [0, -0.99, 6], [Math.PI / 2, 0, 0], () => {
        loft(
          b,
          '#e6a126',
          [
            [0, 2.09, 1.77],
            [4, 1.83, 1.48],
            [8.75, 1.17, 1.35, 0.38],
            [10.13, 0.24, 0.19, 1.55],
          ],
          { id: bill, kind: K.PLAIN },
        );
        loft(
          b,
          '#dc7626',
          [
            [0, 1.76, 0.77, 1.71],
            [7.68, 1.35, 0.77, 1.81],
            [9.78, 0.24, 0.37, 1.6],
          ],
          { id: bill, kind: K.PLAIN },
        );
        for (const s of sides) {
          oval(b, '#c33218', [s * 1.05, 7.48, 1.821], [0.731, 1.34, 0.99], bill);
          oval(b, '#96532c', [s * 1.771, 3.75, -0.17], [0.162, 0.79, 0.21], bill);
        }
      });
    });
  });
}

function jay(part) {
  const mantle = '#697887',
    chest = '#cdc7b7',
    pale = '#fbf2da',
    cap = '#354053';
  part('body', null, [0, 9, 0], (b) => {
    const id = oval(b, mantle, [0, 9.9, 0.05], [5.58, 6.31, 9.05], undefined, [-0.342, 0, 0], 13);
    oval(b, chest, [0, 9.31, 2.72], [5.32, 5.86, 6.15], id, [-0.277, 0, 0], 14);
  });
  part('tail', 'body', [0, 9, -4], (b) => fan(b, [0, 9, -3.97], 14, 3.14, 0.23, [cap, slate]));
  part('legs', 'body', [0, 7.8, 0], (b) => feet(b, 1.62, 7.8, false, 0.463));
  part('fold', 'body', [0, 11, 0], (b) => {
    for (const s of sides) {
      const wing = nextId();
      oval(b, cap, [4.29 * s, 10.86, -3.24], [1.91, 3.53, 8.82], wing, [-0.327, -s * 0.132, 0], 12);
      for (let i = 0; i < 4; i++) {
        const x = s * (5.84 - 0.12 * i * i);
        oval(b, i % 2 ? slate : '#52677b', [x, 9.22 + i * 1.34, -4.51], [0.72, 1.1, 5.95], wing, [-0.27, -0.172 * s, 0.05], 9);
        oval(b, feather, [x, 9.58 + i * 1.34, -4.45], [0.81, 0.95, 1.29], wing, [-0.26, -s * 0.175, 0], 8);
      }
      oval(b, '#8996a2', [s * 5.117, 11.36, -0.89], [1.752, 2.84, 4.43], wing, [-0.37, -0.03 * s, 0], 10);
    }
  });
  part('head', 'body', [0, 14, 5], (b) => {
    moved(b, [0, 15.13, 5.06], [-0.023, 0.266, 0.183], () => {
      const head = oval(b, cap, [0, 0.15, -0.69], [4.51, 4.83, 5.44], undefined, undefined, 13);
      oval(b, pale, [0, -0.16, 1.04], [4.68, 4.84, 4.83], head, undefined, 13);
      for (const s of sides) {
        oval(b, pale, [s * 3.59, -0.72, -0.491], [1.35, 2.54, 2.77], head, [-0.384, s * 0.218, 0]);
        eye(b, head, [s * 4.18, 0.617, 2.893], s, 1.24, '#60452e', true);
      }
      for (const n of [-1, 0, 1]) twig(b, [1.45 * n, 3.536, -0.77], [n * 2, 5.239 - 0.31 * n * n, -4.54], 1, 0.024, cap, { id: head }, 6);
      twig(b, [0, -0.54, 4.56], [0, -1.12, 8.68], 1.222, 0.081, jet);
    });
  });
}

function raven(part) {
  const base = '#1c2536',
    black = '#181e2b',
    sheen = '#34506a';
  part('body', null, [0, 20, 0], (b) => {
    const id = oval(b, base, [0, 20.6, 0], [9.99, 10.73, 18.59], undefined, [-0.287, 0, 0], 14);
    loft(
      b,
      night,
      [
        [14.7, 4.72, 6.95, 8],
        [21.4, 8.69, 9.56, 10.54],
        [25.3, 8.45, 7.89, 12.51],
        [33.4, 6.67, 6.48, 15.34],
      ],
      { id, kind: K.CLOTH },
    );
    for (const s of sides) {
      oval(b, base, [s * 4.01, 14.3, -0.39], [3.12, 4.58, 4.21], id);
      for (let i = 0; i < 4; i++)
        twig(
          b,
          [i * 1.974 * s, 26.4, 17.63 - 0.533 * i],
          [i * 2.32 * s, 16.2 + i * 0.54, 21.78 - 0.64 * i],
          2.21,
          0.086,
          i % 2 ? '#22384a' : base,
          { id },
          6,
        );
    }
  });
  part('tail', 'body', [0, 20, -12], (b) => fan(b, [0, 20.23, -12.56], 24.1, 6.744, 0.199, [base, black]));
  part('legs', 'body', [0, 16, 0], (b) => feet(b, 3.64, 16, false, 1.18));
  part('fold', 'body', [0, 23, 0], (b) => {
    for (const s of sides) {
      const wing = nextId();
      oval(b, black, [s * 6.6, 21.44, -6.29], [4.52, 6.19, 20.62], wing, [-0.227, -s * 0.177, 0], 14);
      for (let i = 0; i < 5; i++) {
        const x = 10.11 - 0.209 * i * i,
          z = -9.54 - i * 2.515,
          y = 17.44 + i * 1.83;
        oval(b, i % 2 ? base : '#2f3b55', [s * x, y, z], [1.722, 2.03, 12.51], wing, [-0.246, -s * 0.21, 0.08], 10);
        oval(b, i % 2 ? '#3b4c6a' : sheen, [s * (x + 0.21), y + 1.29, z + 5.62], [1.858, 2.27, 7.7], wing, [-0.21, -s * 0.21, 0], 10);
      }
      oval(b, '#293f54', [s * 8.625, 23.51, 0.4], [3.528, 5.67, 11.55], wing, [-0.253, -s * 0.044, 0], 13);
      for (let i = 0; i < 3; i++)
        oval(b, sheen, [s * 11.47, 21.81 + i * 1.74, -0.28 - i * 2.56], [0.82, 0.72, 2.356], wing, [-0.321, -s * 0.111, 0]);
    }
  });
  part('head', 'body', [0, 30, 15], (b) => {
    moved(b, [0, 32.84, 15.97], [0.089, 0.172, -0.054], () => {
      const head = oval(b, base, [0, 0, 0], [7.5, 7.98, 9.34], undefined, [-0.14, 0, 0], 15);
      oval(b, '#2d4157', [0, 2.44, 0.16], [7.06, 5.74, 8.79], head, undefined, 13);
      for (const s of sides) {
        eye(b, head, [s * 6.73, 0.35, 3.71], s, 1.927, '#aa7150', true);
        oval(b, night, [s * 6.99, 2.172, 3.461], [0.72, 0.486, 3.15], head, [0.053, -s * 0.443, 0.12]);
      }
      moved(b, [0, -1.07, 6.14], [Math.PI / 2, 0, 0], () => {
        const bill = nextId();
        loft(
          b,
          '#151a27',
          [
            [0, 3.846, 3.327],
            [4.9, 3.07, 2.79, 0.02],
            [8.97, 2.034, 2.05, 1.06],
            [11.03, 1.253, 1.213, 2.18],
            [12.16, 0.12, 0.13, 3.997],
          ],
          { id: bill, kind: K.PLAIN },
        );
        for (const s of sides) oval(b, '#555b64', [s * 2.49, 5.41, -1.22], [0.47, 1.962, 0.344], bill, [0.21, 0, s * 0.22]);
      });
    });
  });
  part('jaw', 'head', [0, 29.5, 22], (b) => {
    moved(b, [0, 32.84, 15.97], [0.089, 0.172, -0.054], () => {
      moved(b, [0, -1.07, 6.14], [Math.PI / 2, 0, 0], () => {
        const bill = nextId();
        loft(
          b,
          '#394150',
          [
            [0, 2.85, 1.694, 3.226],
            [6.78, 2.24, 1.303, 3.79],
            [11.54, 0.184, 0.327, 3.48],
          ],
          { id: bill, kind: K.PLAIN },
        );
      });
    });
  });
}

export { gull, jay, raven };
