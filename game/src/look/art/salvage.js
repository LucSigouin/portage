import { heap } from './heap.js';
import { engine } from './engine.ts';
import { K, ring, rod, nextId, twig, tau, moved, oval, disc, gold, red, straw, loft } from './drawing.js';
import { tin, cream, iron, flag, coil, up, flat } from './kit.js';

const rust = '#a74e2a',
  orange = '#e15c23';

function buoy(b, spent) {
  const id = nextId();
  loft(
    b,
    orange,
    [
      [-0.21, 0.203, 0.203],
      [0.021, 0.441, 0.441],
      [0.212, 0.49, 0.49],
      [0.432, 0.405, 0.405],
      [0.576, 0.239, 0.239],
      [0.601, 0.178, 0.178],
    ],
    { id, kind: K.PAINT, sides: 20 },
  );
  disc(b, [0, 0.231, 0], 0.491, 0.149, cream, id, flat, K.PAINT, 20);
  for (const y of [0.135, 0.324]) ring(b, [0, y, 0], y < 0.2 ? 0.478 : 0.452, 0.021, rust, id, up);
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    oval(b, iron, [0.477 * Math.sin(a), 0.136, 0.477 * Math.cos(a)], [0.024, 0.026, 0.024], id);
  }
  disc(b, [0, 0.611, 0], 0.116, 0.107, iron, id, flat);
  moved(b, [0, 0.586, 0], [0, 0, -0.101], () => {
    twig(b, [0, 0, 0], [0, 1.198, 0], 0.043, 0.034, iron, { id, ...tin });
    for (const y of [0.302, 0.566, 0.832]) disc(b, [0, y, 0], 0.046, 0.102, cream, id, flat);
    if (spent) {
      rod(
        b,
        [
          [0, 0.938, 0],
          [0.102, 0.967, 0],
          [0.146, 0.798, 0.059],
        ],
        0.016,
        red,
        id,
      );
      return;
    }
    moved(b, [0, 1.062, 0], flat, () => flag(b, 0.662, 0.37, '#c2341d', cream));
    oval(b, gold, [0, 1.187, 0], [0.083, 0.088, 0.083], id);
    coil(b, 0, -0.056, 0, 0.171, 3, 0.026);
    rod(
      b,
      [
        [0.14, 0.072, 0.053],
        [0.314, -0.091, 0.216],
        [0.409, -0.283, 0.339],
        [0.521, -0.506, 0.483],
        [0.725, -0.477, 0.401],
      ],
      0.026,
      straw,
      id,
      K.ROPE,
    );
  });
}

export const salvage = { junk_heap: heap, machinery: engine, wreck_buoy: buoy };
