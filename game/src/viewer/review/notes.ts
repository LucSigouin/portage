import type { Asset } from '../library/assets.ts';

import { second } from './second.ts';

export const studies = [
  ...second,
  ['landmark/bedroll',
   'The blanket is a rigid slab. Two stacks of brown blocks stand in for boots, and the cup has no handle.',
   'Sink the blanket into a buffalo-check fold. Show the spiral of the roll, buckle the straps and give the boots laces and worn toes.'],
  ['attachment/planter',
   'The berries sit on green balls. The pointed roots and bare trellis give little sense of what a paddler can harvest.',
   'Train a berry vine up the poles. Let roots peek through broad leaves, then pin a painted crop marker to the cedar slats.'],
  ['animal/gullYoung',
   'A tube joins the head to the body. The blank wing and flat feet lose the markings and stance of a young gull.',
   'Carry the neck down into the breast. Layer brown scallops over the folded wing, hook the bill and set the pink feet apart.'],
  ['landmark/drying_rack',
   'The red shirt hangs like a board. Two small white rectangles are the only clues that someone has washed their socks.',
   'Pin a check shirt by its shoulders. Give the socks heels and striped cuffs, sag the line and bind the crossed poles with twine.'],
  ['landmark/stump_bench',
   'The smooth stumps look like cut posts. A few loose shapes on the plank barely suggest the work being done here.',
   'Flare the roots, split the bark and expose the growth rings. Put a bow saw and a half-painted paddle within reach of the axe.'],
  ['animal/loonNest',
   'A flat mud disc with sticks around its rim has no hollow. At a glance it could be an old fire pit.',
   'Weave rushes into a low bowl. Leave one barred feather by the water’s edge and keep the nest empty for late August.'],
  ['attachment/firebox',
   'Five straight bars and pale patches flatten the fire into the stove top. It’s hard to tell which parts are hot.',
   'Lift the grate into iron arches. Break the coals into dark crusts and hot centres, with a sliver of orange in each vent.'],
  ['landmark/campfire',
   'The thin tripod meets at a bare point and the little black pot merges with it. The cut logs have no end grain.',
   'Lash the poles, suspend a green enamel pot on a chain and show fresh cuts on the wood. The flames illustrate the lit state.'],
  ['animal/beaverStumps',
   'Three smooth cones look machine sharpened. A scattering of identical chips gives little evidence of how the trees fell.',
   'Bite uneven facets out of the pale wood. Scatter splinters near the largest cut and leave strips of bark on the peeled branches.'],
  ['attachment/rain_catcher',
   'The canvas, patch and lashings have character. From the side the cloth hides most of the pail and the path of the water.',
   'Stripe the hem to trace the sag. Lift the corners above a tin throat and catch the drip in an enamel pail. Check deck clearance before fitting.'],
] as const;

export const refinements:Record<string,string>={
  'map/island:blue_burn':'Show the blueberry patches at the feet of blackened snags.',
  'map/island:pylon_line':'Show the lightning-split pine on Windbound Rock with its fallen half.',
  'map/island:truss_bridge':'Leave a flat landing and draw the water pulling past the blazed pine at Last Calm.',
  'map/island:boom_bay':'Float a line of chained logs along the gravel bar.',
  'map/island:fogbound':'Lose the far shore in two bands of fog.',
  'map/island:whistle_rock':'Pull the red canoe onto bare granite and expose the hole in the bow.',
  'map/island:scrapyard_bar':'Show the old logging camp and smithy chimney at Camp Nine.',
  'map/island:the_boathouse':'Put the old pointer boat on skids beside the tool shed.',
  'map/landmark:scrapyard_bar:forge_hearth':'Use an anvil and smoke in place of the shared cabin.',
  'map/landmark:the_beacon:radio_tower':'Show the spruce laid ready beside the cairn. The current flames imply the fire is already lit.',
};
const checks:Record<string,string>={
  'effects/survival/pull-the-bell-rope':'Effectively silent in the lab. Pull the rope at Bell Dock with the listener nearby before changing the mix.',
  'effects/the-portage/let-go':'Quiet release. Check the transition out of a carry with footsteps still playing.',
  'effects/the-country/wolves-across-the-water-night-':'Check the distant call over night ambience. Preserve the sense of distance.',
  'effects/the-country/raven':'Check the call against wind at the intended distance.',
  'effects/the-country/whisky-jack':'Check whether the soft call survives the shoreline ambience.',
  'effects/the-country/gulls-on-gull-rock':'Check the flock over water and paddling sounds near Gull Rock.',
  'effects/wildlife/snowshoe-hare-rustle':'Listen for the rustle at close range with footsteps playing.',
  'effects/wildlife/red-squirrel-rustle':'Check the rustle in the trees with wind playing.',
  'effects/interface/hover':'Test the quiet hover tick over the menu music. Keep repeated passes unobtrusive.',
};
const standouts:Record<string,string>={
  'crew/tom':'The plaid, pack and crutch tell you who he is before you see his face.',
  'camp/pack':'The red cup and worn straps are a useful reference for other camp gear.',
  'landmark/bush_plane':'The floats and painted registration hold up even at a small size.',
  'animal/loon':'The checkered back and clean neck band make the species legible immediately.',
};

export const statuses=['Redraw','Refine','Preview','Listen','Keep','Signal OK'] as const;
export type Status=typeof statuses[number];
export function review(a:Asset):[Status,string] {
  const {id,group,kind}=a;
  const study=studies.find(s=>s[0]===id);
  if(study)return ['Redraw',study[1]];
  if(refinements[id])return ['Refine',refinements[id]];
  if(checks[id])return ['Listen',checks[id]];
  if(kind==='Audio')return ['Signal OK',a.sound?'The lab registered output.':'The file decoded with an audible signal.'];
  if(group==='island')return ['Preview','Show the waterline and neighbouring shore. The isolated terrain tile leaves a hard square edge.'];
  if(group==='node'&&!['node/attic','node/office','node/hatchet'].includes(id))
    return ['Preview','Show the close-up gathering model alongside this distant version before spending time on a redraw.'];
  if(group==='prop'&&!id.startsWith('prop/reed-'))
    return ['Preview','Show the close-up field model here. The simplified silhouette is useful at a distance.'];
  if(['animal/otterSlide','animal/mooseTracks'].includes(id))
    return ['Preview','Give the marks a patch of shoreline so their depth and spacing are visible.'];
  if(['interface/icons-cross','interface/icons-steady'].includes(id))
    return ['Preview','Check the stroke colour against paper. The thin mark almost disappears in the library.'];
  if(/^public\/upgrades\/fit-(firebox|radio|rudder|planter|winch|figurehead|lantern_mast|fishing_rig)-/.test(id))
    return ['Preview','Crop both fitting views around the mount. At this scale the change is easy to miss.'];
  return ['Keep',standouts[id]??({
    '3D model':'The silhouette reads at library size. No priority redraw.',
    Drawing:'No priority line or shape changes at preview size.',
    Image:'No priority changes to framing or detail at preview size.',
    Video:'No priority visual issue in the six sampled frames.',
    Font:'The specimen renders clearly.',
  })[kind]];
}
