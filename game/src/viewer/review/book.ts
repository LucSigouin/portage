import { byId } from '../library/assets.ts';
import { review, studies } from './notes.ts';
import reviewed from './reviewed.json';
import { redrawIcon, redrawPrint } from './prints.ts';

const field:Record<string,[string,string]>={
  otterSlide:['The brown strip floats on the page. Neither end tells us where the otter went.','Cut a wet run through the sand and widen it at the water. Leave two little fish along the banks.'],
  mooseTracks:['The angular marks look like scattered chips without the mud around them.','Alternate the split hoofprints down the bank. Pair each with two smaller dewclaw marks and lead the trail into the shallows.'],
  driftwood_pile:['Straight pale poles look like lumber.','Twist the bleached branches together and leave knots, bark and pebbles along the tide line.'],
  cattail_stand:['The brown cylinders end abruptly above a few thin blades.','Split the ripe heads, fan the leaves around the stems and plant the stand in shallow water.'],
  berry_bush:['Blue dots sit on two solid green shapes.','Group the berries under individual leaves. Give the clusters dark centres and edge the patch with tiny white flowers.'],
  apple_tree:['Loose apples hang in the air below a single mass of leaves.','Nest the fruit in a forked crown. Rest a ladder against the branches and scatter windfalls by the basket.'],
  mushroom_log:['The caps line up on a smooth timber.','Split the rotten wood and vary the size of the orange caps. Add a younger cluster at ground level.'],
  birch:['The yellow crown is clear, but the gathering point is easy to overlook.','Expose the roots and keep the little sign and hanging tool clear against the white trunk.'],
  spruce:['The stacked tiers hide the trunk and the ground where you would gather.','Break up the tips and raise the lowest boughs over a spreading root system and a few red caps.'],
  stone_outcrop:['The square blocks have few clues to how the stone broke.','Step the ledges along a shared seam. Add bright moss on top and fallen chips below.'],
  clay_bank:['The tidy grey slab looks like a retaining wall.','Expose a cool clay seam in the warm bank. Overhang the cut with grass and scatter loose pieces at its foot.'],
  crate:['The loose lid and straps say little about the contents.','Prop the lid upright, pack the supplies in rows and coil a loose length of rope at the corner.'],
  shed:['The oversized base and flat roof dominate a plain box.','Bring the door down to a plank step. Frame it with painted boards, a gable vent and a coil of rope.'],
  junk_heap:['A jumble of boards hides what can be salvaged.','Separate the washer, bed frame and fuel can. Leave two smaller tins right at the edge.'],
  boat_wreck:['A few thin ribs and a loose board barely outline a boat.','Beach the open hull on sand. Run a yellow painter over the gunwale and keep the red motor visible.'],
  machinery:['The angled cover obscures the mechanism and the tall supports distract from it.','Expose the cable drum, flywheel and gauge. Put the machine on a low bed with a wooden step.'],
  rain_barrel:['The trough and loose cup are disconnected from the barrel.','Brace the gutter over the open top. Put the enamel cup under the tap among small flowers.'],
  garden_bed:['Identical round plants and a blank sign make the crops hard to tell apart.','Train the tomatoes up a string behind a row of greens. Paint the crop on the sign and add a boardwalk.'],
  fishing_spot:['The float and fish hang in empty space.','Bend the rod over a dark pool and hang the catch beside a basket. Lily pads pick out the surface.'],
  wreck_buoy:['The square flag and smooth float give little sense of wind or water.','Fork the pennant, stripe the pole and trail the line into a ring of ripples.'],
  message_bottle:['The neck and cork sit apart from the empty cylinder.','Tuck a folded note under a cord around the sealed jar. Rest it among wet stones and red berries.'],
  cache:['The lid and paper hover above a plain yellow box.','Open a painted, brass-bound chest just enough to show the papers. Seat it on a patch of grass.'],
  beacon_lamp:['The straight sticks and solid green collar conceal the kindling.','Bind the high poles above the split wood. Separate the green boughs and leave the birch bark visible inside the stone ring.'],
  'spruce-1':['Large overlapping triangles flatten the crown.','Separate the dark, drooping boughs and hook the exposed roots over a low bank.'],
  'spruce-2':['This tree repeats the green of its neighbours.','Cool the needles to blue-green and lift the lower branches above a patch of mushrooms.'],
  'spruce-3':['Wide, flat tiers make the slim tip feel disconnected.','Stretch the crown into a slender spire and break the outline with offset sprays.'],
  'spruce-4':['The broad lower skirt hides most of the trunk.','Raise the blue-green canopy above a bare trunk on a small sandy rise.'],
  'pine-1':['The broad pads have very little support underneath.','Open up the crooked limbs beneath the needles and carry the trunk into a fan of roots.'],
  'pine-2':['The profile is almost identical to the first pine.','Turn the open side forward, lift the crown and brighten the shaded roots with a few red caps.'],
  'birch-1':['The white trunk stops in midair.','Anchor the wide golden crown with dark roots, stones and tufts of grass.'],
  'birch-2':['At this angle the fork repeats the first tree.','Turn the fork away and deepen the gold to give the second birch a narrow silhouette.'],
  'birch-3':['The third canopy repeats the same yellow foliage.','Open a gap between the branches and shift the leaves to early autumn orange.'],
  'scrub-1':['A smooth green mound could just as easily be a rock.','Uncurl fern fronds from a low mat of leaves and show the teeth along their edges.'],
  'scrub-2':['A lighter green is the only obvious difference between the two mounds.','Turn the fronds to ochre, tilt the spray and add white flowers around the edge.'],
  'boulder-1':['The light stone is smooth on every side.','Break the top into mossy shelves and tuck a family of bright mushrooms against the face.'],
  'boulder-2':['Two rounded stones have no clear fracture line.','Cut a diagonal seam beneath a cap of moss. Soften the base with pale flowers.'],
  'boulder-3':['The oval pair repeats the neighbouring rocks.','Stand the broad face upright. Set orange caps against the shady side and leave the lit edge clear.'],
  'sedge-1':['A few straight spikes disappear at small sizes.','Bend fresh blades around blue bells and open white flowers. Let lily pads define the waterline.'],
  'sedge-2':['Three blades give the second clump little character.','Push the tips the other way, warm the older blades to straw and open a gap around the blooms.'],
};
const terrain:Record<string,string>={
  home_knoll:'The pale square of terrain hides the gathering of tools, bedding and firewood that makes this the first camp.',
  cabin_roofs:'The roof disappears among the trees. Its broken outline would help identify the place from the water.',
  birch_islet:'The grove is too small to pick out the pale trunks or see the opening under the canopy.',
  orchard_hill:'The tilled ground and fruit trees blend into the surrounding forest at this scale.',
  the_boathouse:'The crop leaves little sense of where a paddler would tie up or find the old boat.',
  supper_rock:'The broad stretch of ground makes the little overnight camp hard to find.',
  heron_marsh:'The dry edges of the tile hide where the marsh meets the beaver works.',
  silo_twins:'The pale rock has no open water around it to set off the colony.',
  blue_burn:'The dark snags are hard to separate from the scrub at ground level.',
  steeple_rock:'The patch of forest gives little sense of how the dock leads up to the bell.',
  pylon_line:'Without a waterline the exposed rock looks like another piece of woodland.',
  scrapyard_bar:'It takes a close look to tell the work yard from the other forest clearings.',
  truss_bridge:'The crop leaves out the current, the most important clue to what lies ahead.',
  boom_bay:'The isolated terrain loses the connection between the log boom and the gear on shore.',
  dam_crest:'The line of laundry is too fine to stand out against the ground from above.',
  otter_rock:'The otters and the path down to the water are difficult to see from this height.',
  quarry_face:'The overhead view flattens the cut. It is hard to judge the drop to the quarry floor.',
  fire_tower_ridge:'From above, the lookout loses much of its height against the hillside.',
  plane_bay:'The thin shape of the aircraft gets lost in the texture of the clearing.',
  fogbound:'A square of terrain alone gives little sense of the fog closing over the inlet.',
  wolf_sand:'There is little contrast between the beach and the rest of the ground without water around it.',
  leaning_pine:'Looking down on the canopy hides the angle of the trunk against the shore.',
  dads_lean_to:'The shelter roof hides the bedding, and the bank ends at the square edge of the preview.',
  the_beacon:'The overhead crop makes it hard to tell the pile of firewood from the cairn.',
  whistle_rock:'From this far back, the little canoe and shelter barely break the texture of the rock.',
};
const landings:Record<string,string>={
  home_knoll:'Bring the open shelter, camp kettle and workbench together around the first fire.',
  cabin_roofs:'Open the broken roof toward the water so the rafters frame the supplies.',
  birch_islet:'Curve a grove of golden birch around the shelter and its little cooking fire.',
  orchard_hill:'Set the farmhouse between a rain barrel and apple trees. Bring the vegetable beds down to the water.',
  the_boathouse:'Run a short jetty out from the tool shed and beach the damaged pointer alongside.',
  supper_rock:'Use one tall pine to shelter a roll of plaid and a pot over the fire.',
  heron_marsh:'Sink the margins into the shallows and thread the dam through beds of reeds below the lodge.',
  silo_twins:'Clear the pale ledge of trees and scatter gulls of different ages across the rock.',
  blue_burn:'Blacken the soil below a stand of dead trunks. Bright blueberry bushes fill the gaps along the shore.',
  steeple_rock:'Lead a timber dock toward the bell and the red roof behind it.',
  pylon_line:'Strip the windward face bare. Show the split tree and the fallen half against a wide shelf of granite.',
  scrapyard_bar:'Open the yard between the hoist and smithy so the brick chimney rises above the machinery.',
  truss_bridge:'Set the marked trunk on the last low ledge. Bend white strokes through the current below it.',
  boom_bay:'Bind the logs into a raft in front of the hauling gear on the sand.',
  dam_crest:'Stretch the washing across an exposed ledge. The red shirt carries across the water.',
  otter_rock:'Trace the slide from one otter on the rock to a second in the water.',
  quarry_face:'Carve the hillside into steps and leave the winch at the foot of the cut.',
  fire_tower_ridge:'Raise the tower over the flagstones and trees, with the ranger hut tucked against its legs.',
  plane_bay:'Turn the yellow wing across the opening in the spruce. Fringes of reeds mark the shallows.',
  fogbound:'Mute the water around a wooded cove and veil the taller trees with strips of mist.',
  wolf_sand:'Pull the trees back and look down on a trail of paw prints crossing the beach.',
  leaning_pine:'Give the swept branches open sky. Tuck the cache and berry bush under the leaning trunk.',
  dads_lean_to:'Show the open side of the shelter above a steep bank, with the bedroll and fire close by.',
  the_beacon:'Isolate the stack of pale stones and the unlit signal fire at the edge of a bare rock.',
  whistle_rock:'Leave the granite open around the red canoe and the pitched tarp.',
};
const missing:Record<string,string>={
  blue_burn:'A healthy forest and a canoe hide every sign of the burn.',
  pylon_line:'The unbroken line of spruce gives no hint of the lightning strike.',
  truss_bridge:'The still lake looks like the quieter stops upstream.',
  boom_bay:'An empty canoe gives no clue to the old log drive.',
  fogbound:'The far shore looks just as sharp here as it does on a clear day.',
  whistle_rock:'The boat is intact and afloat, which hides the reason for stopping.',
  scrapyard_bar:'One cosy cabin stands in for an entire logging camp.',
  the_boathouse:'The shared cabin leaves out the boat that gives Pointer Landing its name.',
  forge_hearth:'The cabin looks like another place to sleep. The metalwork is missing.',
  radio_tower:'The bright flame gives away a fire the player has yet to light.',
};
const fittings:Record<string,[string,string]>={
  firebox:['the floor just ahead of the woven seat','Look down through the new iron grate to the coals below.'],
  radio:['the stern deck','Turn the dial and speaker toward the viewer and leave the carrying handle in silhouette.'],
  rudder:['the stern post','Show the red blade, hinge straps and steering lines against the paper.'],
  planter:['the starboard platform','Fit the new berry trellis beside the hull and leave the little watering can in view.'],
  winch:['the forward deck','Include the drum, boom and hanging crate so the whole lifting path is visible.'],
  figurehead:['the tip of the bow','Frame the carved loon in profile, with space around its bill and striped neck.'],
  lantern_mast:['the foredeck near the prow','Follow the post from its foot to the curled hook and the glowing lantern.'],
  fishing_rig:['the starboard rail','Follow the rod out over the water and bring the reel and bindings into the foreground.'],
};

function describe(id:string){
  const asset=byId.get(id)!;
  const [status,note]=review(asset);
  const key=id.split('/')[1];
  const study=studies.find(row=>row[0]===id);
  if(study)return {issue:study[1],change:study[2]};
  if(status==='Refine')return {issue:missing[id.split(':').at(-1)!],change:note};
  if(asset.group==='island')return {
    issue:terrain[key],
    change:landings[key],label:'Landing miniature · illustrative scale',
  };
  if(id.startsWith('public/upgrades/')){
    const [,part,state]=id.split('/').pop()!.split('-');
    const [position,detail]=fittings[part];
    return state==='bare.webp'
      ?{issue:'The full canoe view makes it hard to spot the empty mount on '+position+'.',change:'Circle '+position+' in red and cream. Keep the same angle for the fitted view.',label:'Mount guide'}
      :{issue:'The fitting on '+position+' gets lost when the entire canoe fills the frame.',change:detail,label:'Fitted close-up'};
  }
  if(id.startsWith('interface/'))return {
    issue:'The original relies on a stroke supplied by the game. It nearly disappears in the library. Both sizes here use the game’s stroke.',
    change:key==='icons-cross'?'Fill the arms with rust ink and leave a fine dark edge so the cross stays clear on paper.':'Broaden the level dash and give it a pine-green fill so the steady reading holds at small sizes.',
    label:'Revised mark',
  };
  const [issue,change]=field[key];
  return {issue,change,label:asset.group==='animal'?'Shoreline study':'Game close-up with new setting'};
}

const ids=reviewed.filter(id=>{
  const asset=byId.get(id)!;
  return asset.kind!=='Audio'&&review(asset)[0]!=='Keep';
});
export const entries=[...new Set<string>([...studies.map(row=>row[0]),...ids])].map(id=>{
  const {name,svg}=byId.get(id)!;
  const after=svg?(id.startsWith('interface/')?redrawIcon(id==='interface/icons-cross'):redrawPrint(id)):null;
  return {id,name,svg,after,...describe(id)};
});

