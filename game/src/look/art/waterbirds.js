// Drawn in metres facing +Z. Each section turns about its own joint.
import { K, sides, nextId, loft, oval, twig, rod, shift, line, ink } from './drawing.js';

const blueBlack = '#1e3141',
  bone = '#efe4cb',
  slate = '#55738c',
  honey = '#e9a034';
function eye(b, p, side, r, id, iris) {
  oval(b, iris, p, [r * 0.52, r, r], id, undefined, 10);
  oval(b, '#1b2028', shift(p, side * r * 0.375, 0, 0.08 * r), [r * 0.29, r * 0.664, 0.674 * r], id);
  oval(b, '#fff6d6', shift(p, side * r * 0.611, r * 0.301, r * 0.259), [r * 0.102, r * 0.18, r * 0.176], id, undefined, 5);
}
export function heron(part) {
  const ash = '#91abb8',
    bill = nextId(),
    back = nextId(),
    feet = '#78502f';
  part('body', null, [0, 0.74, -0.02], (b) => {
    oval(b, '#8298a8', [0, 0.751, -0.023], [0.134, 0.143, 0.279], back, [-0.144, 0, 0], 12);
    oval(b, '#a8b3b9', [0, 0.711, 0.091], [0.104, 0.113, 0.143], back, [0.168, 0, 0], 10);
    for (const x of [-0.069, 0, 0.069]) {
      oval(b, blueBlack, [x, 0.704, -0.291], [0.055, 0.03, 0.156], back, [-0.332, -x * 2, 0], 9);
      oval(b, slate, [x * 0.82, 0.611, -0.014], [0.038, 0.081, 0.053], back, [0.116, 0, 0]);
    }
  });
  for (const side of sides) {
    const leg = nextId(),
      x = side * 0.057;
    /** @type {[number,number,number]} */
    const ankle = [x, 0.375, side === 1 ? 0.016 : -0.126],
      foot = [x, 0.018, side === 1 ? 0.174 : -0.074];
    const limb = side > 0 ? 'L' : 'R';
    part('leg' + limb, 'body', [x, 0.712, 0], (b) => {
      twig(b, [x, 0.712, 0], ankle, 0.021, 0.014, feet, { id: leg });
      oval(b, '#906544', ankle, [0.023, 0.031, 0.024], leg);
    });
    part('foot' + limb, 'leg' + limb, ankle, (b) => {
      twig(b, ankle, foot, 0.014, 0.012, '#9c6239', { id: leg });
      for (const j of [-1, 0, 1]) twig(b, foot, [x + j * 0.08, 0.008, foot[2] + (j ? 0.111 : 0.148)], 0.012, 0.003, feet, { id: leg }, 6);
      twig(b, foot, [x, 0.007, foot[2] - 0.063], 0.01, 0.002, feet, { id: leg }, 5);
    });
  }
  // Bent neck, pale bib and two rows of slate dashes on the throat.
  const throat = nextId();
  part('neckLow', 'body', [0, 0.835, 0.187], (b) => {
    loft(
      b,
      '#ddcfb4',
      [
        [0.563, 0.017, 0.018, 0.218],
        [0.63, 0.061, 0.057, 0.185],
        [0.732, 0.083, 0.087, 0.169],
        [0.833, 0.078, 0.073, 0.189],
        [0.88, 0.069, 0.072, 0.197],
        [0.925, 0.062, 0.066, 0.181],
        [0.973, 0.052, 0.06, 0.146],
        [1.018, 0.045, 0.054, 0.116],
        [1.045, 0.043, 0.052, 0.101],
      ],
      { id: throat, sides: 12, kind: K.PLAIN },
    );
    oval(b, '#ddcfb4', [0, 1.022, 0.115], [0.047, 0.049, 0.055], throat);
  });
  part('neckHigh', 'neckLow', [0, 1.022, 0.115], (b) => {
    loft(
      b,
      '#ddcfb4',
      [
        [1.018, 0.045, 0.054, 0.116],
        [1.045, 0.043, 0.052, 0.101],
        [1.076, 0.043, 0.052, 0.098],
        [1.103, 0.044, 0.054, 0.104],
        [1.134, 0.045, 0.062, 0.136],
        [1.177, 0.051, 0.094, 0.195],
        [1.214, 0.042, 0.05, 0.225],
      ],
      { id: throat, sides: 12, kind: K.PLAIN },
    );
  });
  part('bib', 'neckLow', [0, 0.75, 0.16], (b) => {
    for (const side of sides) {
      const x = side * 0.032;
      oval(b, '#eee1c4', [x, 0.689, 0.214], [0.034, 0.143, 0.034], throat, [0.072 * side, 0, 0.132 * side]);
      for (let j = 0; j < 4; j++) {
        const p = [x * 1.173, 0.731 + j * 0.057, [0.246, 0.248, 0.25, 0.247][j]];
        twig(b, p, shift(p, -x * 0.38, 0.051, j === 3 ? -0.029 : -0.003), 0.009, 0.003, blueBlack, { id: throat }, 5);
      }
    }
  });
  part('fold', 'body', [0, 0.8, 0], (b) => {
    for (const side of sides) {
      // Three long primaries and a fan of paler shoulder feathers.
      const wing = nextId();
      oval(b, '#617e93', [side * 0.084, 0.795, -0.104], [0.078, 0.109, 0.263], wing, [-0.251, 0.026 * side, 0], 11);
      for (let j = 0; j < 4; j++) {
        const col = [blueBlack, '#33516c', '#456b85', '#67869b'][j];
        oval(
          b,
          col,
          [side * (0.128 + 0.005 * j), 0.731 + j * 0.034, -0.208 + 0.031 * j],
          [0.034, 0.038, 0.204],
          wing,
          [-0.241, 0.052 * side, 0],
          9,
        );
      }
      for (let j = 0; j < 5; j++) {
        oval(
          b,
          j % 2 ? '#7698ad' : ash,
          [side * (0.135 + 0.005 * j), 0.795 + 0.022 * j, 0.041 - 0.041 * j],
          [0.031, 0.042, 0.109],
          wing,
          [-0.658 + j * 0.116, 0.177 * side, -0.07 * side],
          9,
        );
      }
      line(
        b,
        '#334d64',
        [
          [side * 0.15, 0.784, 0.092],
          [side * 0.178, 0.749, 0.041],
          [side * 0.166, 0.726, -0.033],
        ],
        0.006,
        wing,
      );
    }
  });
  part('head', 'neckHigh', [0, 1.182, 0.23], (b) => {
    const head = oval(b, bone, [0, 1.208, 0.245], [0.072, 0.075, 0.128], undefined, [0.084, 0, 0], 12);
    for (const side of sides) {
      const x = side * 0.054;
      oval(b, blueBlack, [x, 1.233, 0.224], [0.026, 0.027, 0.091], head, [0.068, side * 0.115, 0], 9);
      const a = [x, 1.251, 0.216],
        tip = [x * 0.86, 1.197, -0.117 + (side > 0 ? 0.062 : 0)];
      rod(b, [a, [x * 1.13, 1.266, 0.131], [x, 1.228, 0.031], tip], 0.009, blueBlack, head, K.PLAIN, 12, 6);
      twig(b, tip, shift(tip, -0.008, -0.021, -0.079), 0.009, 0.001, blueBlack, { id: head });
      eye(b, [0.063 * side, 1.216, 0.281], side, 0.024, head, '#ffb844');
    }
    twig(b, [0, 1.195, 0.317], [0, 1.142, 0.611], 0.04, 0.003, honey, { id: bill }, 8);
    twig(b, [0, 1.177, 0.307], [0, 1.139, 0.608], 0.024, 0.001, '#c4742b', { id: bill }, 7);
    for (const d of sides) twig(b, [0.035 * d, 1.19, 0.326], [0.002 * d, 1.142, 0.611], 0.004, 0.001, '#894b2e', { id: bill }, 5);
  });
}
export function loon(part) {
  const id = nextId(),
    deep = '#192937',
    crown = '#1c4545';
  part('body', null, [0, 0, 0], (b) => {
    oval(b, bone, [0, -0.008, 0.019], [0.154, 0.126, 0.335], id, [0.03, 0, 0], 14);
    oval(b, deep, [0, 0.057, -0.043], [0.161, 0.117, 0.329], id, [-0.051, 0, 0], 14);
    for (const side of sides) {
      oval(b, deep, [side * 0.039, 0.072, -0.331], [0.058, 0.028, 0.138], id, [0.183, side * 0.132, 0], 8);
      oval(b, bone, [side * 0.051, 0.056, 0.218], [0.09, 0.073, 0.141], id, [-0.123, 0, 0], 10);
    }
  });
  part('fold', 'body', [0, 0.08, 0.03], (b) => {
    for (const side of sides) {
      // The checkers follow the camber of the wing on both sides.
      const wing = nextId();
      oval(b, '#1d3542', [side * 0.108, 0.083, -0.061], [0.065, 0.079, 0.258], wing, [-0.042, -side * 0.034, 0], 14);
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 7; k++) {
          const t = (k - 2.9 + (j % 2) * 0.46) * 0.249,
            arc = 0.109 + j * 0.382;
          const q = Math.sqrt(1 - t * t),
            z = -0.061 + t * 0.258;
          const x = 0.106 + 0.066 * q * Math.cos(arc) - 0.034 * t * 0.258,
            y = 0.083 + 0.079 * q * Math.sin(arc) + 0.042 * t * 0.258;
          const sz = (0.019 - j * 0.002) * (0.754 + q * 0.246);
          oval(b, '#efe8ce', [side * x, y, z], [0.006, sz * 0.735, sz], wing, [0, 0, side * arc], 6);
        }
    }
  });
  part('neck', 'body', [0, 0.087, 0.252], (b) => {
    const neck = loft(
      b,
      crown,
      [
        [0.07, 0.094, 0.091, 0.246],
        [0.144, 0.088, 0.084, 0.265],
        [0.226, 0.066, 0.08, 0.303],
        [0.302, 0.065, 0.069, 0.331],
      ],
      { sides: 14, kind: K.PLAIN },
    );
    for (const side of sides)
      for (let n = 0; n < 6; n++) {
        const a = (n - 2.3) * 0.32;
        twig(
          b,
          [side * 0.089 * Math.cos(a), 0.143, 0.266 + 0.083 * Math.sin(a)],
          [side * 0.078 * Math.cos(a), 0.19, 0.287 + 0.085 * Math.sin(a)],
          0.008,
          0.007,
          bone,
          { id: neck },
          5,
        );
      }
  });
  part('head', 'neck', [0, 0.282, 0.335], (b) => {
    const head = oval(b, '#1e3f40', [0, 0.302, 0.335], [0.084, 0.087, 0.117], undefined, [0.134, 0, 0], 14);
    oval(b, deep, [0, 0.338, 0.335], [0.079, 0.057, 0.103], head, [0.068, 0, 0], 11);
    for (const side of sides) eye(b, [side * 0.075, 0.311, 0.372], side, 0.022, head, '#e9552b');
    twig(b, [0, 0.285, 0.408], [0, 0.308, 0.573], 0.031, 0.002, blueBlack, { kind: K.PLAIN }, 8);
  });
}
export function loonChick(part) {
  const sable = '#735845',
    fluff = '#b89769';
  part('body', null, [0, 0, 0], (b) => {
    const id = oval(b, sable, [0, 0.039, -0.004], [0.102, 0.078, 0.178], undefined, undefined, 10);
    oval(b, '#9a724e', [0, 0.076, -0.028], [0.093, 0.061, 0.132], id, [-0.045, 0, 0]);
    for (const s of sides) oval(b, '#a47c56', [s * 0.074, 0.068, -0.041], [0.032, 0.045, 0.109], id, [0.045, -0.112 * s, 0]);
  });
  part('neck', 'body', [0, 0.052, 0.075], (b) => {
    oval(b, fluff, [0, 0.049, 0.096], [0.093, 0.078, 0.096], undefined, undefined, 11);
  });
  part('head', 'neck', [0, 0.126, 0.119], (b) => {
    const head = oval(b, '#886647', [0, 0.145, 0.117], [0.074, 0.082, 0.083], undefined, undefined, 11);
    for (const s of sides) {
      oval(b, '#d1b182', [s * 0.058, 0.125, 0.135], [0.028, 0.044, 0.054], head);
      eye(b, [0.066 * s, 0.159, 0.15], s, 0.015, head, '#583722');
    }
    twig(b, [0, 0.143, 0.174], [0, 0.131, 0.258], 0.02, 0.003, ink);
    for (let i = -1; i < 2; i++)
      twig(b, [i * 0.023, 0.214, 0.115], [i * 0.033, 0.243 - i * i * 0.009, 0.084], 0.016, 0.001, sable, { id: head }, 5);
  });
}
