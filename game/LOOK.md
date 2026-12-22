# The look: Ink & Wash (B2) in the game

`src/look/` draws the game in Luc's pick, B2. It reads the state and never changes it. All of it sits behind `createWorldView()`.

**No motion rules (Luc, 2026-11-17: "i want you to be as free as possible building the game").** The old rule that outranked the rest, "nothing shimmers, ripples or re-wobbles", is lifted, and so is "nothing moves by itself": animals, fire, smoke, cloth and trees may move. Lines below that still speak of either rule tell how the look is built today, not what it must stay. How it is built: every stroke is worked out from the object it is on, never from the screen; line boil is off by default; one clock, `paintTime`, drives all motion: it follows `state.time`, capped at real time, and stops when paused.

## Where things are

| File | What it holds |
|---|---|
| `b2/*.js` (+ `.d.ts`) | B2's code, moved: `post` (pen, paper), `palette` (washes, shared uniforms `GU`), `detail` (pen marks by material), `geo` (`Builder`), `water`, `sky`, `waves`, `canoe`, `flora` |
| `world-view.ts` | The `WorldView`. Builds the scene, syncs it each frame, culls, renders |
| `art/`, `art/places/` | Drawings from Redraws, Field Notes and the 25 Atlas studies. The game builds these meshes directly |
| `close-art.ts`, `forest.ts` | Nearby detail, harvested variants and forest visibility |
| `canoe/*.ts` | The 22 attachments and what they are drawn with. Guide: `LOOK-canoe.md` |
| `world/*.ts` | Landmark drawings by region, island dressing, detail by distance, the node material. Guide: `LOOK-world.md` |
| `presets.ts`, `scatter.ts`, `props.ts`, `terrain.ts` | Region presets, seeded placement, instanced props, the ground |
| `nodes.ts`, `landmarks.ts`, `characters.ts`, `attachments.ts` | One registry each. Step 2 adds meshes here |
| `daylight.ts`, `quality.ts`, `surface.ts`, `marks.ts`, `effects.ts`, `canoe.ts` | Time of day, quality ladder, wave and shore numbers, world marks, puffs, hull and crew |
| `crew.ts`, `hero-windows.ts` | Who the players are (`crewOf`), what each wears (`outfitOf`), and where each hero is on the window |
| `weather.ts`, `rain.ts`, `lamps.ts` | The rules' weather as eased numbers, the rain's pen strokes, the lights and their glows |

## Finding the drawings in play

The galleries in `docs/mockups/` are design records. Edit the playable models in `src/look/art/`. The game loads no gallery pages or screenshots.

- `field.js` picks the drawing for each plant and find. `CloseArt` moves instances between distant, ready and spent batches. Keep the same transform and ink across a move. A floating find also needs the current wave height. The return trip has a 22% distance margin so a bobbing camera cannot make the drawing flicker.
- `nature.js` keeps the trunks and low branches of distant trees lined up with the detailed trees. Forest tiles can be set aside only when their trees, shadows and reflections are all out of view. Check `tests/look/forest.test.ts` and the island approaches in `e2e/tests/world.spec.ts`.
- `places/index.js` aligns the landmarks to the island table. The two landings and the log rests on the carries have their own drawings. Check the ground under new feet, the landing approach and the walking clearances in `tests/look/solids.test.ts`.
- `residents.js` and `wildlife.js` supply the figures and their moving parts. Keep the animal budget in `tests/look/animals.test.ts` when changing a rig.
- `outfit.js` supplies the canoe fittings. `stow.js` ties down a pack for each crew member carrying camp. Check the seats, parked paddles and chest lid with `tests/look/camp.test.ts`.

## Heroes: the crew and the canoe never go soft

Luc's rule: the player never goes blurry and never loses drawn detail, at any zoom and any window size. It holds for every crew member and for the canoe with its attachments. These are the **heroes**. Everything else is the **world**, and may shed detail.

- **The canvas is always the window's own pixels** (`windowPixelRatio`). At 100% the world matches the canvas, including on high-density screens. The render scale controls the world independently of the heroes. Supersampling has a pixel cap.
- **The world's passes leave the heroes out.** They are still in the mirrored pass, so they reflect.
- **The hero pass draws them apart** (`b2/post.js`, "The hero pass"). Each hero gets a window: a rectangle of the canvas round it (`hero-windows.ts`). Inside it:
  1. The world's depth is copied in, then the heroes are drawn at one sample per canvas pixel, 4x multisampled. So a tree in front still hides them.
  2. The world's ink buffer is copied in, then the heroes are drawn over it at two ink texels per pixel, fine strokes on.
  3. The same pen shader as the world's runs on that merged buffer. It writes only pixels a hero touches: the hero, its outline, its foam line. Every other pixel keeps the world.
- **No seam.** One pen, and its widths are in canvas pixels at both sizes. A hero's outline is worked out against the world behind it, at the canvas's size.
- **At rung 0 with the world at full size the picture is the old one.** Only pixels on a hero differ, by sub-pixel rounding (0.1% of the frame).
- The heroes always get the full pen and fine strokes, whatever the settings or the ladder say.
- A hero is: `CanoeView.group` (the canoe and all aboard), and each figure ashore. To make something else a hero, put it under the world view's `heroes` group and return it from `CanoeView.heroes()`.
- **Small shapes get a finer pen.** In `b2/post.js`, `distancePen` measures the vertical field of view in metres at the depth of the object. Both passes use this one curve for people, the boat, wildlife, trees, rocks, equipment and buildings.
  - the numbers are the game's pen's own: `PENS['calm-hull'].hero` in `b2/pens.js`. All of the width up to `start` = 6 m (the camera all the way in sees about 5), then less, smoothly (`fall` 1.2), settling on `floor` = 0.3.
  - the steady pen (`calm: 1`) stays centred through the whole zoom. As the canoe gets smaller, the interior seams fade with the line.
  - The pen samples at least one ink texel away. Below that width, opacity carries the remaining fraction. Scenery keeps a minimum of 34% coverage before the distance and fog fades so a low-resolution drawing still has visible outlines.
  - The nearest surface sets the width for both sides of an edge. A post against the sky gets the same weight as a post against a hillside. A hero takes its depth from the nearest hero texel in reach, independent of the window it falls in.
  - Only pen points within the thinned pen's reach of a hero use it. The rest of the window goes round a second time for the world's own lines at the world's width, with the hero's texels left out.
  - Raise `start` and a hero a little way off gets heavier again. `?pen=bold` is the old thinning: `HERO_PEN` in `b2/post.js` (from 16.5 m, no calming), read by `bold`, `full` and `near` alone.
- **A figure's edge is always a full line** (`CREW_LAYER` in `b2/post.js`, Luc's list item 10). Every mesh of a figure (body, paddle, the tin or tool in hand) is also on the crew layer. The hero pass draws the crew a second time into its ink buffer with `uHero` 2, so their texels are marked 4 higher, and the pen draws the edge between a figure and anything that is not it as a contour. Before, a contour needed a hard step in depth: against the ground a figure stands on, or the hull it sits in, the edge was an interior seam (64% ink, a fifth of that far off), grey and broken. Seams inside a figure (a sleeve over the coat) stay interior lines. Tests: `tests/look/outline.test.ts`.
- **The pen stays on the silhouette at every zoom** (round 4, Luc: "full border on the outline i think it was C"; round pen-far, his pick `calm-hull`). `DEFAULT_PEN` in `b2/pens.js` is `calm-hull`:
  - the steady pen uses 75% of the bold radius at every angle. The old fallback switched widths at individual pixels on narrow pieces. It could leave gaps along the rails and on the figure’s arms.
  - Ground contact closes the outline. Interior seams start at .8 ink. An object retains 20% of its colour along the inside of the stroke. When opposite samples both leave the piece, that rises to 85%. A paddle shaft, a spruce tip and a heron's leg all keep a coloured centre.
  - The steady pen skips the two noise samples for line wobble. In the blue channel of the ink buffer, objects add .25 and contact with water adds .5. The marks are independent, so the pen can distinguish a tree from the ground even if their ink ids coincide. Sky, open water, terrain and pieces tagged `THIN` carry no object mark.
  - where a hero meets the water (the hull, a float, a figure wading) the ink contour carries on along the waterline, under the white foam line. This applies only to heroes (`keelWorld: 0`). Shores, rocks and docks keep their foam line.
  - one pen everywhere: the world, the crew, the canoe and the pick screen's cards. `createPost(renderer, camera, pen)` starts both pens (world and heroes) with it. The cards (`cast-sketch.ts`) read the same `?pen=` and draw at the game's width (`castPenWidth`). The cards use the world's pen and skip the distance adjustment for heroes.
  - the old pens, by the address: `?pen=bold` is C as it was live before the pick, to the letter (its compiled shader's SHA-256 is held in `tests/look/pens.test.ts`: every line of the newer pen sits in an `#ifdef PEN_FAR` block that `bold` never defines). `?pen=today` is the pen before C, to the letter: no `PEN_*` define at all, and the cards keep their old 0.8 width.
  - samples, kept one more round for a before-and-after and not the game's: `?pen=full`, `?pen=near` (round 4), `?pen=soon`, `?pen=calm`, `?pen=fine`, `?pen=calm-keel` (round pen-far).
  - `e2e/tests/look.spec.ts` renders thin shafts through both passes using `tests/look/pen-strip.ts`. It compares both edges, the fill and the clear margins across angles, distances, backgrounds and drawing resolutions.

## The crew

Every player is drawn from their own state by `CanoeView` (`canoe.ts`), the local one the same way as the rest. It reads players through `crewOf` only.

- **Headgear follows the player ID.** `outfitOf(id)` supplies the player's crew colour. Coats and trousers follow the character. The same person looks the same on every screen. Figures are kept by player ID, with player 0 made first so its pen seeds match the solo game.
- **Seats come from the rules**: `seatTransformForHull(tier, player.seat)`, on every hull tier. Seats 0 (stern) and 1 (bow) sit on the cane seats. Seats 2 and 3 kneel between them. A player aboard with no seat (the rules never make one; a staged shot does) takes the first seat nobody holds.
- **The starter kit makes room**: on the two bare hulls, with someone kneeling amidships, the pack, the tin and the small things are drawn shoved up to the thwart (`buildStarterKit(shape, true)`).
- **What each one does is their own flag**: `paddling` (a stroke), `bailing` (a tin, bilge to gunwale, the paddle laid down), `asleep` (slumped aboard, laid on their back ashore), else at rest. Each eases in and out. Never the canoe's speed: a drifting canoe shows nobody paddling.
- **One stroke clock** for the crew, so paddlers are in time. Counted along the hull from the stern, every second one works and rests their paddle on the other side.
- **The stroke** (`STROKE_KEYS` in `b2/canoe.js`, Luc's list items 2 and 9): the blade goes in ahead of the knees, is drawn back square along the hull to the hip for the first `STROKE_PULL` (0.6) of the stroke, comes out, turns flat and swings forward low and clear of the water, quicker than it was pulled. Both hands work ahead of the chest. The hands stay on the shaft, the lower one rides above the gunwale, and the shaft crosses the gunwale outboard: a wider hull takes the blade further out (`beam`), a higher gunwale takes the lower hand up the shaft (`gunwale`). Nothing passes through the hull's side between the waterline and the gunwale (`tests/look/stroke.test.ts`).
- **The stroke is drawn for the voyageur's shoulders.** A hand its arm cannot reach rides up the shaft toward the grip until the arm is at full stretch, 3 cm at the most (`SHAFT_SLIDE`, in `pose` of `b2/canoe.js`). It happens to a kneeler's lower hand as the blade swings forward: the scout holds up to 2.5 cm higher than the voyageur there. Not beside an outrigger's deck, not bailing, not asleep.
- **Astern** the stroke is played backwards: the blade goes in behind and is pushed toward the bow. The rules keep no paddling direction per player, so the look reads it from the canoe going astern (`speed` under -0.05; back to forward strokes over +0.05).
- **A paddle changes sides in the recovery** (stroke 0.87, `CHANGE_AT` in `canoe.ts`), the blade out of the water and flat. It is a level carry across the bow: the grip comes to the lap, the shaft lies level and points straight ahead half way, the hands change places on it, and it goes down on the other side. It takes 0.9 s (`CHANGE_SECONDS`), and the crew's stroke clock waits for it. Hands low and close to the body, the blade never over a head and never through the hull. Only with room ahead of each paddler (`roomToChange`): the paddle is carried over whatever lies there, never higher than the chest.
- **Kneelers beside an outrigger deck paddle in the well.** The deck's inner edge is never nearer the centreline than `DECK.inner` (`canoe/deck-parts.ts`). A kneeler's recovery runs the pull backwards with the blade turned edge on, the shaft stands nearer upright so the tip stays short of the deck (`well`), the stroke stays between the spars (`sparsAlong`), and `clearOfDecks` draws a paddle in along its own shaft wherever its tip would pass the planks' ends. The well is 24 cm on the long hull: there the shaft may come within 1.5 cm under the gunwale. A bow or stern paddler past a deck's end stops the stroke short of it (`span`).
- **The patched hull wears its bark where it shows** (`canoe/mends.ts`, hung by `CanoeView` on tier 1 only). No other hull is touched by it.
  - `buildMends`: laps folded over the rails and a sheet on the bow deck, edged in pitch. No lap lies where the lone paddler's blade crosses the rail.
  - `buildSheets`: four sheets of pale bark along each side (`SIDE_SHEETS`) and five inside each side (`INSIDE_SHEETS`), from the walls to the keel. Each is run round with a fat black line of pitch, and two old seams are payed with pitch from end to end (`PITCHED_SEAMS`). This is what reads from 9 m. The sheets lie on the hull's own stations and strake edges, so they sit flat on the planks. The bow keeps its old paint and her name.
- **Walking is each player's own change in position.** Stepping out of the canoe, or a new state, is not a stride.
- **Ashore the paddle stays in the canoe** (Luc's list, item 11): across the gunwales at the seat the player last sat in (`leave()` in `b2/canoe.js`, a `berth` group per player in `CanoeView`), the way it rests aboard. Never seen aboard, the seat of their number. A seat someone else sits in now shows no left paddle. Boarding, it is in the hands again. Hidden with the crew (`showPlayer`).
- **Ashore the picked tool is in the right hand** (item 16): `player.selectedTool`, drawn by `hand-tools.ts` the first time it is picked, its working end carried ahead and up (`TOOL_CARRY`). Nothing with none picked, nothing aboard (the paddle wins), nothing asleep. Each crewmate's tools draw in ink ids of their own, outside the shared counter's range, so a tool never merges into the mitt that holds it (`tests/look/ashore.test.ts`).
- **Standing still is still**: no breath, no turn of the shoulders. Only walking and jumping move a figure ashore.
- **A jump is drawn from the state's count alone** (Luc's list, Round 3). `player.leap.steps` says how far into a jump a player is, and `leapHeight` how high: `CanoeView.sync` lifts the figure by that (`figures().lift`) and never touches the state's own height, so the camera, the name and the prompts stay level. `look/jump-pose.ts` turns the count into four numbers for `stand(..., jump)`: `trail` (the legs behind from the push, early in the rise), `tuck` (the knees drawn up over the top), `arms` (both swung up to the chest; the hand with a tool less), `crouch` (the knees giving over planted feet for 0.15 s after the landing). All four are 0 outside a jump, so nothing here moves by itself, and no clock is used: every screen draws the same jump. The stride waits in the air. There is no crouch before take-off: the feet leave the ground on the step the key arrives. Tests: `tests/look/jump.test.ts`.
- New pose: add it to `createCrew` in `b2/canoe.js` (`paddle(..., more)` for seated ones, `stand(..., lying, holding, jump, sole)` ashore), drive it from a player flag in `CanoeView.sync`, and report it in `figures()`.

## The ladder

`FrameLadder` in `quality.ts` moves the world's quality one change at a time. The heroes are not on it.

- The first six steps reduce weather detail, reflections, fine strokes and pen anti-aliasing. With the default fixed render scale, rung 7 simplifies the forest and leaves the pixel dimensions alone.
- **Lower resolution when frames slow down** in Graphics enables dynamic resolution. In this mode rungs 7 through 11 reduce the resolution to 90%, 80%, 72%, 60% and 50% of the budgeted drawing size. The final rung also simplifies the forest. Both the startup test and subsequent changes use the selected mode.
- **The chip test** (`startOnFittingRung` in `world-view.ts`): on the first frame, before anything is shown, the frame is drawn back to back on a few rungs and the chip waited for. Before the first timing two frames are drawn and thrown away, and one before every other (`FIRST_WARM_UP_FRAMES`, `WARM_UP_FRAMES`): the frame after the one that compiles the shaders still runs long. The game starts on the best rung whose frame fits (`fittingRung`): 90% of the gap, so 15 ms on a 60 Hz screen. Rung 0 fits up to what the ladder itself calls on time (17.5 ms, `topFitMilliseconds`): the margin never takes a pixel from a machine at the line. This Mac on a 5120×2160 window is such a machine (about 17 ms). Up to five rungs are timed, then the top once more if there is time, inside half a second (`CHIP_TEST_MILLISECONDS`; the rung being timed when it runs out is finished). A chip too slow to finish starts on the last rung. `&chiptest=0`, `&rung=N` and `&hold=1` leave it out.
- **Long** is judged against the gap the frame was meant to have (`FrameInfo.dueSeconds`, never under a 60th): half a second of frames is long when they come over 5% further apart than meant. On a 60 Hz screen that is 17.5 ms, under 57 a second. A 30 Hz screen or a 30 cap is not a slow chip. A 144 Hz screen sheds nothing to chase 144.
- **Warm-up**: the first 3 seconds by the clock count for nothing.
- **Down**: two seconds of long frames step one rung down. Past twice the gap it drops two, past three times three.
- **Finding its level**: at the start, after a settings change and when a game begins, steps down may follow each other two seconds apart. That ends at the first ten seconds of good frames, or after thirty seconds, whichever comes first. From then on every change is ten seconds from the last.
- **Up**: after ten seconds of good frames the ladder asks (`asking`). The world view times the rung above inside one frame (`answerLadder`) and the ladder climbs only if it fits. Told no, it asks again after a minute of good frames, then after five, then leaves that rung alone. When the rung above fits with room to spare, the chip was busy at load: it goes to the best rung that fits in one change (`climbTo`).
- **Never pumping**: a rung that was climbed to and then runs long is out for the session, and the ladder goes back to the rung it left in one change. After a failed climb of several rungs every later climb is one rung. A rung that ran long twice is out too. So a rung is tried and dropped once at most.
- A graphics settings change starts it over from rung 0, without a new chip test.
- Do not shorten the ten seconds. A ladder that flips is shimmer.
- Asking costs one long frame (three draws of the rung above): at most three a rung in a session.

## What a frame costs

1920×1080, rung 0, this Mac (M5), milliseconds per pass: reflection 0.7, colour 3.5, ink 2.2 to 3.0, pen 3.3 on an island (1.8 on open water), heroes 0.0 to 0.2. The colour pass on open water is 6.8.

- By rung, a whole 1920×1080 frame afloat with the chip to itself, as a share of rung 0 (5.9 ms): rungs 1 to 3 save 5%, rung 6 is 79%, rung 9 is 52%, rung 10 (60%) is 45%, rung 11 (50%) is 38%. About a quarter of a frame is fixed: no rung removes it, and the heroes' full-size pass is part of it.
- Every surface material has a twin for the mirrored pass (`userData.mirror`). Only the twin can `discard`. A shader that can discard is shaded before the chip knows what hides it. Without it the colour and ink passes shade each pixel once. Keep `discard` out of the plain material.
- Measure with `&bench=N&benchpass=<pass>` (`overlay` is the rain's strokes and the marks): the slope of frame time against N is that pass's cost. Other pages share the chip, so compare A and B in the same page, in turns.
- Weather and night, whole frame on open water, measured in one quiet minute by drawing 24 frames back to back and reading a pixel: clear day 9.7, rain 9.8, storm 10.4, night with lamps 10.1, storm at night 11.5, the same with rung 1 shed 10.0. Every weather shader branch is behind a uniform, so a clear day pays nothing.

## Building a mesh

Everything is built with `Builder` (`b2/geo.d.ts` lists every call). Ground at y = 0, metres, front toward -z.

```ts
builder.box(1, 0.5, 1, PAL.wood, { pos: [0, 0.25, 0], kind: KIND.WOOD });
builder.beam([0, 0, 0], [0, 2, 0], 0.03, PAL.iron, { id: THIN });
```

- **Material tags** (`kind`) pick the pen marks drawn inside a wash: `PLAIN WOOD BARK NEEDLE LEAF CLOTH METAL ROPE SHINGLE STONE DRIFT BIRCH PAINT SIDING PATCH CANE SOIL`. Left out, it is guessed from the colour. Tag it.
- **Ink ids** (`id`): the pen draws a line wherever two ids meet. Each piece gets its own. Pass a shared `id` to merge pieces. `id: THIN` is never outlined: use it for ropes, wires and lattice.
- **`glow`**: 0 to 1 of the flat colour showing through shade and mist. Loot uses 0.14. A lamp is 1.
- Colours come from `PAL` (`b2/palette.d.ts`). Do not invent a second palette.

## Adding things (step 2)

Call these before the view mounts. Each replaces the stand-in drawn today.

- **Attachment**: `registerAttachment(id, (context) => ({ object, update? }))`. Build in the mount's own space: origin is the rules engine's mount, +y up. `context` gives hull tier, half beam, gunwale height. `update(canoe, time)` runs each frame. All 19 are drawn in `canoe/`: author in canoe space with `partBuilder(context, seed)`. See `LOOK-canoe.md`.
- **Landmark**: `registerLandmark(kind, (builder, detail) => { ... })`. Built twice: `detail` true for near, false for the far outline. See `LOOK-world.md`.
- **Scavenge node**: `registerNode(typeId, (builder, stage) => { ... })`. Parts inside `stage.fresh()` go when it is used up, parts inside `stage.spent()` only show then. Set its mark height in `NODE_MARK_HEIGHT`. See `LOOK-world.md`.
- **Character**: `registerCharacter(npcId, build)`. Faces -z, feet at the origin.
- **Prop** (tree, rock, reed): add a kind to `VARIANTS` in `scatter.ts`, a builder to `PROP_BUILDERS` in `props.ts`, and a placement rule in `scatterIsland`. Props are instanced, so no per-instance code.
- **Region preset**: add an id and an entry to `PRESETS` in `presets.ts` (rock, moss and sand colours, moss rule, bedding spacing, flora mix), then a rule in `presetIdFor`. Rules read island data only. Never tune one island by name.

## Time of day

`daylight.ts` blends three palettes (`DAY`, `DUSK`, `NIGHT`) and an overcast one, by hour and weather. `DAY` is B2 exactly and is flat from 07:00 to 19:30. `world-view.ts` copies the result into `GU`:

| Uniform | Drives |
|---|---|
| `uLight`, `uShadowTint`, `uPaper`, `uLightDir` | Lit wash, shade, highlight, light direction |
| `uFogColor`, `uFogDensity` | Mist. Density comes from the weather's visibility |
| `uSkyTop`, `uSkyLow`, `uCloud`, `uCloudLight`, `uOvercast`, `uFarTint` | Sky, cloud cover, the painted far ridges |
| `uSunColor`, `uSunDir`, `uSunGlow` | Sun or moon as painted |
| `uWaterDeep`, `uWaterMid`, `uWaterPale`, `uInkBlue`, `uFoam` | Water washes and strokes |

`paletteAt(hour, overcast, storm)`: a storm pulls the greyed sky and water down to slate and takes a quarter of the light. The foam stays bright.

In `b2/sky.js`, the camera crosses from −π to +π looking north. Features painted by azimuth must repeat after one turn. `skyWash` fits an integer number of noise cells into each octave, and `skyNoise` blends the last cell into the first. Apply the same wrap to edge displacement, mist and tree heights. `e2e/tests/sky-wrap.spec.ts` compares the join with neighbouring columns on the rendered dome as the clouds drift.

## Weather and night

The rules own the weather. `weather.ts` turns `state.weather` into a handful of numbers (`weatherGoals`) and eases them on paint time (`easeWeather`), so a paused game holds them still. `world-view.ts` (`syncLight`, `syncLamps`) copies them into `GU`. Nothing has a clock of its own. Nothing flashes: there is no lightning.

| Effect | Follows | Where |
|---|---|---|
| Rain strokes | `WEATHER[kind].rain`, `stormLevel`, the wind | `rain.ts`. 2400 slanted pen strokes, each with a place in the world, in a 30 × 18 × 30 m box round the eye. A stroke leaving the box comes back on the far side, clear at that moment. Drawn last, at the window's size. A stroke stops at whatever stands in front of it: a tree, a roof, the ground, the canopy, the crew (see below). Pale at night, lamp-coloured inside a pool |
| Rings on the water | rain level | `rainRings` in `b2/water.js`. Each cell keeps its own time. A ring is clear at both ends of its life, so none pops |
| Wet ground | rain level | `uWet` in `b2/palette.js`: what faces the sky darkens |
| Storm sky | `stormLevel` | the storm palette, and a second darker cloud wash hung low (`b2/sky.js`) |
| Whitecaps | wind speed (from 5.5 m/s, full at 9.5), region roughness, the chop | `b2/water.js`. White marks in the ripple strokes' own hand. Each keeps its own slow time. Near the eye the big marks were bands ten pixels thick: within 8 m the wind whitens the pen's own ripple strokes instead (the set a metre across), so nothing is drawn twice. The middle set takes over by 18 m and the biggest comes in from 30 to 48 m. Do not tie them to a passing crest alone: that whitened the whole view every few seconds (the brightness test caught it as a pulse) |
| Fog | `kind === 'fog'` (`uVeil`) | the sky closes and the ridges and far shore go into it; the foot of a near island softens before its top. The Beacon's fog wall is untouched: 35% visibility, no veil |
| What is coming | `nextKind`, `secondsRemaining`, the wind | a cloud bank in the next weather's colour stands on the upwind horizon for the last 90 s (the rules' storm warning) and climbs. Slate for a storm, grey for rain, low and pale for fog, light for a clearing |
| Stars, moon | hour, cloud, fog | fixed on the dome, never under a pixel across, no twinkle |
| Lamp pools | `canoe.lanternLit` + `lantern_mast`, `firebox` fitted, a camp on the island, `flags.beacon_lit` | `lamps.ts`, `uLamp` in `b2/palette.js` and `b2/water.js`. A warm pool in two flat tones with a hand-wobbled edge. On the water the wash is thin and the pen marks carry the light: the ripple strokes inside the pool are drawn in the lamp's colour. Inside it a thing has its own colours back. Four slots: lantern, firebox, Beacon, nearest camp fire |
| Glows | the same | `LampGlows`: a wash on a card facing the eye, round every burning flame. In the mirror, out of the ink buffer |

- Lamp light shows by `lampShareAt`: none in daylight, all of it at night, 40% under a full storm by day.
- No lamp flickers. A flame that pulsed would break the first rule.
- An attachment with a flame returns `lamp: [x, y, z]` (canoe space) from its builder. `CanoeView.lights()` reports them in the world.
- The rules have no "firebox is burning" flag: it shelters whenever it is fitted, so it glows whenever it is fitted.
- **Rain behind things.** The canvas has no depth of its own, so each pixel of a stroke is held against two depths (`behind` in `rain.ts`): the world's (the ink buffer's), and the heroes'. The heroes are not in the world's depth, so `b2/post.js` hands the rain each hero window's depth as it draws it, and the rain copies it into one buffer of its own: one triangle per window, nothing drawn twice. A stroke's quad is mostly clear paper, so the depths are read only where the stroke marks the pixel, and the heroes' only in a frame that has a hero window: read on every fragment it cost 0.2 ms in a storm. `post.js` finds the hook as `userData.behind` on a layer it draws over the sheet. A stroke nearer the eye than 2.2 m is not drawn at all, so close to the ground there is no rain between the eye and it.
- New weather effect: add a number to `WeatherLook`, a goal in `weatherGoals`, a rate in `EASE`, and a uniform in `GU`. Gate the shader work on the uniform so a clear day pays nothing.

## The built view

When the player builds from the canoe builder, the client holds one still, framed view of the canoe for six seconds (`client/builtview.ts`, `BUILT_VIEW_SECONDS`). The look's part in it:

- `WorldView.canoeBounds()` says how big the canoe is as drawn, in canoe space, with everything bolted on and the crew left out (`CanoeView.bounds`). The client frames that box.
- The pose has its own lens (34 degrees, `BUILT_VIEW_FIELD`). It is one pose: the client works it out once and hands it over every frame until the view ends.
- A build draws no puff. `probe().puffs` counts the puffs in the air, for the test.

## The arrival card

- **Asked for by Luc** (bugfix list, Round 3; it was the one exception to the old "nothing moves by itself" rule, lifted 2026-11-17): the first time the crew reaches a place, a paper print in the upper middle of the screen reveals a landscape and the place's name. A brush stroke runs under the name and a red seal settles beside it (`interface/arrival.ts`, clock in `client/viewmodels/arrival.ts`, places in `data/places.ts`).
- **It is gentle by rule**: once per place per save, 1.3 s to arrive, 2 s held, 0.5 s to leave. The lettering stays the same size as the print appears, holds and fades. Only the seal changes size as it lands. Nothing loops, flashes or moves the camera or the world.
- **Settings, Accessibility, "Arrival cards"**: Animated, Still (written whole, taken away whole) or Off. A browser that asks for less motion starts on Still. `arrival.css` holds no transition and no animation, and a test keeps it so. Do not use this card as leave to animate anything else.

## Water and ground

- The water mesh is displaced by the rules engine's wave table (`b2/waves.js`). The same code gives the foam line on hulls and rocks.
- The water shader works the shore out from the island table (`groundAt` in `b2/water.js`). No shore map to bake.
- `surface.ts` packs the numbers and mirrors both shaders in JavaScript for the tests. Change one, change the other.

## Gates

```
npm --prefix game run check                                   # typecheck + unit tests (tests/look/)
PORTAGE_URL=http://localhost:5221 npm --prefix e2e test       # browser: bot, keys, settings, interface, look, canoe, world
```

`e2e/tests/look.spec.ts` checks:

- full-size drawing, 0 changed land pixels, canoe on the drawn water, clean console
- 55 fps afloat, with the full canoe, mid-game, and zoomed fully out on an island at rung 0
- the heroes at the window's size on rung 11 (the world at half size) and at 5120×2160
- the player as sharp on rung 11 as on rung 0, in a crop of the player: at least 30% of the crop is pixel for pixel the same on both rungs (39 to 51% measured: that is the player; 2 to 5% with `&hero=0`), and its edges keep 85% of their strength (90 to 97% measured: the world in the crop is softer; 48 to 70% with `&hero=0`)
- what is aboard below the waterline is drawn: with `&floor=0.05` the water left in the hull (`&hullwater=1`) paints over 1,456 pixels of the canoe's window, and with today's floor 0
- the chip test at load: 24 times the work starts on rung 11 with no change, this machine at the top, `&chiptest=0` leaves it out
- the ladder climbing back after a slow spell, never twice within ten seconds
- the whole crew drawn (real players, `?crew=N`), each at their own seat on every hull tier
- one paddling while three rest, nobody paddling on a drifting canoe, bailing and sleeping and walking by the player who does them
- the same picture whichever player the screen follows
- the far figure: thinner pen, less ink, scarf and coat showing, at 1920×1080 and 5120×2160
- the thin pen leaving the near views alone (0 pixels), and thinning without a jump through a zoom

`e2e/tests/weather.spec.ts` checks:

- paused in a storm at night with the lantern lit: 0 pixels change
- playing in a storm at night: the mean brightness never steps more than 0.35 of 255 between two frames (read from the canvas on 120 frames in a row)
- playing in a storm with the strokes left out (`&rain=0`): 0 land pixels change. With them: a few percent. By the camp fire at night: 0
- clear, rain, storm and fog told apart by the sky, the far shore, the rain and the whitecaps (which go when the rules' wind drops)
- the lantern lights the canoe and the water beside it, and nothing far off; the canoe still shows without it
- the rain eases in, and neither falls nor builds while paused
- the next weather standing upwind as its time nears
- 55 fps in a storm, at night, and in a storm at night, 1920×1080, rung 0
- the heroes at the window's size with the full pen in a storm at night on rung 11
- rung 1 sheds the weather's fine work and nothing else
- a rain stroke stops at what stands in front of it: side on to the canoe from 2.6 m the strokes mark the view round it and not the canoe; looking down at the ground from 1.5 m they mark nothing
- the lantern's pool is strokes of lamp light (marks in the lamp's colour on the water beside the canoe, none with the lantern out), and the white marks nearest the eye in a storm are no heavier than a pen line (6 pixels at 1080p, under 8: they were 10)

`tests/look/weather.test.ts` checks the numbers with no graphics card: each goal against the rules' weather, the easing, the lamps against their flags, the rain's box, the storm palette, the chop against the rules' wave table.

`tests/look/crew.test.ts` checks the same from the figures themselves, with no graphics card: clothes by id, seats against the rules on all four tiers, nobody inside another or the hull, each pose by its flag, and the pen's law.

`PORTAGE_LOOK_BREAK='&hero=0'` (or `&rung=11`, `&boil=1`, `&bench=24`, `&heropen=0`, `&hullwater=1`) makes the matching checks fail. Run it when you change them. The crew checks have no switch: break the line in `canoe.ts` they guard (the outfit, the seat, the flag) and watch them fail. The weather checks likewise: feed the rain real time instead of paint time, dip `uDark` every 20th frame, pulse `uWet`, hand `weatherGoals` a clear sky, never light the lantern, snap `easeWeather`, zero `ahead`, swap rung 1, leave the copy of a hero window's depth out of `behind` (or leave `uBehind` at 1 there, or drop the world's depth test from the stroke's shader), drop the line that draws the ripple strokes in lamp light, set `capMid = 1.`.

## The cast

The paddle, the shore poses and the character picker all use the same figures. `characterOf(player)` reads the saved pick, falling back to the player ID for an older save. `CanoeView.member()` replaces a figure when that pick changes and releases its geometry. All four share the ink material.

| Character | Silhouette and clothing | Detail visible from behind |
|---|---|---|
| Voyageur | Slouching toque with a patterned band, ochre toggle coat, one hand at the hip | Two tails of a knotted scarf |
| Trapper | Wide fur collar, earflaps, heavy beard, blue jacket, broad stance | Rolled blanket with two leather straps |
| Angler | Swept rain brim, silver moustache, long green oilskin, tall boots | Wicker creel on a diagonal strap |
| Scout | Pointed hood, copper braid, short terracotta cape, forward lean | Map case across the cape |

### Building and posing a figure

- `createPaddler` in `b2/canoe.js` calls `dressAs` in `look/cast.ts` once. Faces live in `cast-faces.ts`, garments in `cast-outfits.ts` and the shared drawing functions in `cast-shapes.ts`. Use metres measured from the hips, with +z toward the face. `CAST_BUILD` sets shoulder scale and limb thickness. Each moving part remains a single mesh.
- `CAST_COATS` keeps the coat and trousers with the character. The headgear takes the player's colour from `CREW_MARKS`, so four people can pick the same character and still match their marks on the HUD. `tests/look/coats.test.ts` checks the colours on the actual meshes.
- `STANCES` sets the rest pose. The arms blend into the shared stride and release the right hand for a tool. On land, `CanoeView.groundNormal` samples a half-metre patch under the walker. Each ankle follows that plane, the knee takes half the height difference and the boots come level during a jump. See `ashore.test.ts` and `jump.test.ts`.
- For a change in headgear, check the carrying pose. `HEAD_SPAN`, `HEAD_HALF_WIDTH` and `CROWN_Z` in `look/portage.ts` describe the reach and height of a hat under the overturned canoe. `tests/look/portage.test.ts` measures the leaning figure and checks every hull.
- Keep the clearance capsules in `CAST_BUILD[id].solids` with their gear. The bow kneeler has little room behind the bow paddler. The upper elbow folds back late in a stroke. Check the blanket, creel, map case and hat brims against the crew, the paddle and the fittings with `cast.test.ts`, `cast-fitted.test.ts` and `attachments.test.ts`.
- `drawCastSketches` in `look/cast-sketch.ts` frames the four figures at one scale with their feet on one line. The picker renders transparent pictures through the game's pen. Preview the picker at `?shot=cast`, or use `?shot=island&cast=mix` and `?shot=play&cast=mix` to compare the four in the world.
- `portraitScale` gives the stills extra samples before `b2/post.js` reduces them to the card size. The portrait pen keeps buttons, freckles and seams inside a single ink region from sprouting extra outlines. The moving crew use the regular pen. Check the actual transparent edges at standard and high pixel densities with `e2e/tests/cast.spec.ts`.


## Debug switches

| Switch | Does |
|---|---|
| `?look=greybox` | The old placeholder, to compare |
| `&rung=N` | Start N rungs down the quality ladder (0 to 11). No chip test |
| `&chiptest=0` | Leave out the chip test at load: start on rung 0 and let the ladder find its level |
| `&rain=0` | Leave the rain's strokes out (rings, wet and sky stay). Only to prove the land changes nowhere else |
| `&hold=1` | Pin the ladder. No chip test |
| `&bench=N` | Draw each frame N times: true cost, and a way to fail the fps test |
| `&benchpass=<pass>` | With `bench`: only that pass (`reflection`, `colour`, `ink`, `composite`, `hero`) |
| `&hero=0` | Leave the heroes in the world, as it was. Only to prove the sharpness tests can fail |
| `&heropen=0` | The full pen on every hero, however small. Only to prove the far-figure tests can fail |
| `&hullwater=1` | Leave the world's water inside the hull, as it was. Only to prove the floor check can fail |
| `&floor=N` | Draw the hull's floor N metres above the keel (today: 5 cm above the waterline). For the floor check, and to try a lower floor |
| `?crew=N` | The client's switch, not the look's: a real crew of N (2 to 4), the extra players idle |
| `&cast=<id>`, `&cast=mix` | The client's switch: the local player of a staged game as one of the cast, or a crew of four with one of each |
| `&stall=N` | Hold every frame N milliseconds: a slow spell, to watch the ladder |
| `&boil=1` | Line boil on. Only to prove the steadiness test can fail |
| `window.portage.worldView.probe()` | World and canvas size, ladder rung and history (`ladder.chipTest`: what the test at load timed and chose), hero windows, canoe and water heights. `hero.figures`: each crew figure's seat, place, pose and clothes as drawn. `hero.pen`: the pen's share on the local figure |
| `window.portage.worldView.bench(n, pass)`, `.stall(ms)` | The same switches, while it runs |
| `window.portage.worldView.settle()` | Land on the rules' weather at the next frame, without easing: for a staged view that is held still |
| `probe().weather` | Rain, storm, fog, wind, what is ahead, stars, lamp share, strokes drawn, how far the rain has fallen, pools and glows |
| `probe().puffs` | Puffs of smoke in the air or about to rise. A build makes none |
