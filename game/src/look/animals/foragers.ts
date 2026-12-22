/** Two neighbours in their late-summer coats. The high brush of the red
 * squirrel and the black tips of the hare's ears read from down the path. */
import { KIND } from '../b2/detail.js';
import { nextId, THIN } from '../b2/geo.js';
import type { Builder } from '../b2/geo.js';
import { Parts, buildModel, oval } from './rig.ts';
import type { Act, Model, Pose } from './rig.ts';

const RED = { back: '#b84c22', chin: '#ffdd9b', shade: '#77331e', light: '#e37830', nose: '#492829' };
const BROWN = { back: '#a06e43', chin: '#f8e5bd', shade: '#663f2c', light: '#c6955e', nose: '#62342b' };
const tuft = { kind: KIND.CLOTH, axis: 1, flat: true } as const;
const pen = { kind: KIND.PLAIN, flat: true, id: THIN } as const;
const black = '#282432';

function face(b: Builder, hare: boolean): void {
  const c = hare ? BROWN : RED;
  const y = hare ? .333 : .255, z = hare ? -.161 : -.104;
  const id = nextId(), s = hare ? 1.19 : 1;
  oval(b, [0,y,z], [.082 * s,.084 * s,.095 * s], c.back, { ...tuft, id }, 9);
  oval(b, [0,y + .036,z - .009], [.067 * s,.054 * s,.08 * s], c.light, { ...tuft, id }, 8);
  for (const side of [-1, 1]) {
    oval(b, [side * .034 * s,y - .035,z - .059 * s], [.046 * s,.043 * s,.052 * s], c.chin, { ...tuft, id }, 7);
    // Pale eye ring, a bead of reflected sky, and a dark line to the cheek.
    const eye = side * .064 * s;
    oval(b, [eye,y + .012,z - .05 * s], [.028,.032,.031], c.chin, pen, 9);
    oval(b, [eye + side * .01,y + .012,z - .059 * s], [.023,.024,.024], black, pen, 9);
    oval(b, [eye + side * .022,y + .023,z - .074 * s], [.0065,.007,.0065], '#fff7de', { ...pen, glow: .36 }, 6);
    b.beam([side * .03,y - .029,z - .1 * s], [side * .119,y - .035,z - .107 * s], .002, black, { ...pen, r2: .0006 }, 3);
  }
  oval(b, [0,y - .018,z - .109 * s], [.017,.012,.014], c.nose, pen, 6);
  b.beam([0,y - .021,z - .118 * s], [0,y - .047,z - .106 * s], .0025, black, pen, 3);
}

function brush(b: Builder): void {
  const id = nextId();
  // A rust plume, curled back over the shoulders with a pale outer edge.
  oval(b, [0,.137,.163], [.055,.105,.061], RED.shade, { ...tuft, id, rot: [.66,0,0] }, 7);
  oval(b, [0,.255,.216], [.086,.144,.083], RED.back, { ...tuft, id, rot: [.09,0,0] }, 9);
  oval(b, [0,.371,.174], [.088,.115,.076], RED.light, { ...tuft, id, rot: [-.75,0,0] }, 9);
  oval(b, [0,.423,.106], [.056,.077,.054], '#e7a15b', { ...tuft, id, rot: [-1.39,0,0] }, 8);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = i * .34;
    const z = .149 + .074 * Math.cos(a);
    const y = .191 + i * .043;
    b.beam([s * .069,y,z], [s * .079,y + .045,z - .007 - i * .008], .013,
      i % 2 ? '#f1994e' : RED.shade, { ...pen, r2: .0008 }, 4);
  }
}

function build(hare: boolean): Model {
  const parts = new Parts();
  const coat = hare ? BROWN : RED;
  const h = hare ? .333 : .255, z = hare ? -.161 : -.104;
  parts.add('body', null, [0,.103,.064], (b) => {
    const id = nextId();
    const s = hare ? 1.38 : 1;
    oval(b, [0,.123,.034], [.094 * s,.114 * s,.112 * s], coat.back, { ...tuft, id }, 9);
    oval(b, [0,h * .69,z * .47], [.082 * s,.112 * s,.079 * s], coat.back, { ...tuft, id, rot: [-.63,0,0] }, 9);
    oval(b, [0,h * .59,z * .74], [.066 * s,.102 * s,.055 * s], coat.chin, { ...tuft, id, rot: [-.51,0,0] }, 9);
    if (hare) oval(b, [0,.145,.203], [.058,.059,.06], coat.chin, tuft, 7);
  });
  if (!hare) parts.add('tail', null, [0,.1,.112], brush);
  parts.add('head', 'body', [0,h - .05,z + .04], (b) => face(b, hare));
  for (const s of [-1, 1]) {
    const x = s * (hare ? .052 : .035), height = hare ? .116 : .043;
    parts.add('ear' + s, 'head', [x,h + .046,z], (b) => {
      const id = nextId(), rot: [number,number,number] = [.15,0,-s * .13];
      const y = h + .057 + height * .74;
      oval(b, [x,y,z + .009], [.039,height,.028], hare ? black : coat.shade, { ...tuft, id, rot }, 8);
      oval(b, [x,y - height * .13,z], [.038,height * .91,.026], coat.back, { ...tuft, id, rot }, 8);
      oval(b, [x,y - .006,z - .014], [.021,height * .74,.015], hare ? '#dc927b' : '#f59d72', { ...pen, rot }, 7);
    });
    parts.add('hind' + s, null, [s * .066,.12,.064], (b) => {
      const id = nextId(), reach = hare ? .094 : .068;
      oval(b, [s * reach,hare ? .114 : .083,.04], [hare ? .058 : .043,hare ? .1 : .071,reach], coat.light, { ...tuft, id }, 8);
      oval(b, [s * reach,.027,-.009], [.038,.026,reach * 1.26], hare ? coat.chin : coat.shade, { ...tuft, id }, 7);
    });
    const shoulder = s * (hare ? .092 : .066);
    parts.add('paw' + s, 'body', [shoulder,h * .7,z * .44], (b) => {
      const id = nextId();
      b.beam([shoulder,h * .7,z * .44], [shoulder * .77,h * .41,z * 1.09], .038, coat.light, { ...tuft, id, r2: .023 }, 7);
      oval(b, [shoulder * .76,h * .415,z * 1.14], [.029,.043,.031], hare ? coat.chin : coat.shade, { ...tuft, id, rot: [-.37,0,0] }, 7);
    });
  }
  return buildModel(hare ? 'hare' : 'squirrel', hare ? 61 : 62, parts.specs);
}

export const hareModel = (): Model => build(true);
export const squirrelModel = (): Model => build(false);

export function poseForager(pose: Pose, act: Act): void {
  const hare = pose.model.name === 'hare';
  const spring = act.gait, extend = Math.sin(act.t * Math.PI * 2) * spring;
  const nibble = act.feed * (.8 + .2 * Math.sin(act.t * 21));
  const up = act.lift * .24 - nibble * (hare ? .57 : .27) - spring * .48;
  pose.reset().set('body', up).set('head', -.53 * up - .53 * nibble, act.look, .09 * Math.sin(act.t * 2));
  for (const s of [-1, 1]) {
    pose.set('ear' + s, .17 + spring * .93 - act.lift * .26 + .078 * Math.sin(act.t * 8 + s), 0, -s * .16);
    pose.set('paw' + s, .12 + extend * .73 + (hare ? .24 : .46) * nibble);
    pose.set('hind' + s, -.46 * extend);
  }
  if (!hare) pose.set('tail', .89 * spring + .077 * Math.sin(act.t * 7.1), .22 * Math.cos(act.t * 5.23), .14 * Math.sin(act.t * 4));
}
