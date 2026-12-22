# Portage · Shore camp playtest

![First Fire from the lake, captured in the game with the HUD hidden](mockups/portage-shore-camp.png)

## What to try first

At First Fire, press **B** and build a campfire and a workbench. A campfire costs two stones and two pieces of driftwood. The workbench costs three pieces of driftwood and two cattail fibers. Each build briefly reveals the beach. Skip with a key or click. Use **Hold to view camp** to look again without closing the notebook. Make a stone knife by hand and render two pitch at the fire. Take the pitch and three birch bark to the beached canoe, then fit the patched hull in **Canoe builder**.

Once you have built beside the canoe, **B** returns to the builder. Open **Tab → Shore camp** and check which pieces will stay behind. Pack the rest, board with **F**, back away from shore and paddle to a second landing. Step ashore with **F**, face a clearing and use **B → Unpack camp**. Try cutting planks for the ribbed hull with the same bench.

The normal game starts with the leaking canoe. The [separate playtest file](mockups/portage-shore-camp.html) starts after that crossing with supplies for experimenting. Its saves last for the current tab. The regular game keeps its existing save slots.

## How camp works

| Station | Use ashore |
| --- | --- |
| Campfire | Render pitch, boil water, cook and warm up. |
| Workbench | Make a hammer, saw and pry bar. Cut planks and sew learned sailcloth. |
| Smoker | Preserve fish and apples for a trip. |
| Forge | Work scrap into sheet metal and hardware. Make the wrench once you have the materials. |

- **Range** is measured from the character. Work within 6 m. Pack your own stations on the same island within 12 m. The plan and the itemized list distinguish both ranges.
- **Ownership** gives each player one of each station. Any nearby crewmate can craft. Tools go on the shared crew belt. A disconnect preserves the camp for that returning seat. Permanently leaving transfers stations to other crew members where possible and returns materials for duplicates.
- **Packing** uses four external straps. All eight supply slots remain available. Carrying, moving and setting up the same pieces costs nothing. Permanent island facilities stay put.
- **Placement** looks for dry, reasonably level ground ahead of the character. It avoids players, the canoe, obstacles and gathering spots. Unpacking keeps relative positions and headings where possible, then tries another arrangement. When the whole set cannot fit, everything stays packed. Walk inland or turn to another clearing.
- **Crafting** covers all seven tools beyond the starting bailing can. Recipe teaching and ingredient requirements still apply. The menu checks storage after spending materials, including a batch that can free an extra slot. Duplicate tool requests spend nothing.
- **Saves and crew** use save version 9 and network protocol 15. Existing version 8 lake saves start with an empty camp. Everyone in a network session needs the same game build.

## Findings by area

| Area | What the playtests showed | Result or next check |
| --- | --- | --- |
| Opening and camera | The original high angle hid the first bail stroke. Holding the bail key felt long to multiple players. | A rear quarter view shows the tin and thrown water. The camera eases behind the canoe under way. Time the first bail with new players before changing the survival balance. |
| Boat silhouette | The outline separated from thin details when the camera changed scale. | Check both sides of a narrow silhouette, the crew at distance, and a continuous zoom. Preserve the full line on the close hull. |
| Light and terrain | Flat bands of trees and detached shadows weakened the sense of depth. | Local sunlight reaches the ground and water. The boots have contact shadows. The first fishing stand is at the waterline. The unlit canoe cleared the night visibility test. |
| First landing | The compass led inland and several notices arrived together. | Point to the actual landing, prefer dry ground outside the hull, combine notices and call out the two stones for the knife. |
| Camp discovery | The landing prompt opened a long boat attachment list. The backpack appeared full even with all four straps free. | Open Shore camp directly on the introductory landing, away from the boat and when carrying camp. List supplies separately. Leave the builder handy beside a deployed camp. |
| Crafting and feedback | A full inventory let players attempt a craft that could only fail. Quest hints and completed tools moved the next button. | Predict available room for each quantity. Reserve space for recipe rows. Keep the count together. Hold the camp view button to see the work and return to the same page. |
| Controls and accessibility | Some players look for inventory on I. A camera jump on foot can make movement confusing. | Show the current inventory binding. The camp overview leaves the chase bearing and zoom intact and respects reduced camera motion. Check keyboard-only use and larger text on smaller screens. |
| Sound and movement | The game emits distinct construction and packing cues. Browser tests can check events, poses and the visible water throw. | Listen on speakers and headphones during wind and rain. Playtest a moving four-person crew over real network connections. |
| World and progression | Moving a bench between beaches made reaching a second hull upgrade a reason to sail. | Keep testing how often players revisit a camp, leave equipment behind and choose boat attachments over shore stations in an unsupplied journey. |

## Verification

The production build passed. The complete run passed 3,587 tests in 225 files. After adding the final boat status, the six affected suites passed all 190 tests, including a new ownership check. The two-island browser trip passed again. A separate check of the offline file confirmed “Camp · 4 packed” aboard.

The game test suite exercises the rules, rendering calculations, story bots, save migration and network sessions. The browser journey in [shore-camp.spec.ts](../e2e/tests/shore-camp.spec.ts) grants supplies, runs the steering and water simulation at its fixed step and uses the real menus. It builds four stations, crafts a hammer and pitch, patches the hull, packs, saves and continues, then paddles to Chopping Block and sets up the same stations. The network test uses a simulated connection with delay and guest reconnection.

Both starter stations fit at all 25 tested landing berths. All four stations fit at 24 of them. At Fire Tower Ridge, three fit immediately and a full camp needs a larger clearing. The packed set is preserved on refusal. Tests include partial packing, wet ground, a full inventory, boarding near stations, duplicate tools and shared use.

### Independent playtests

Each reviewer started from a fresh context, used a supplied shore start for the workshop and could skip the open-water crossing after boarding. The separate browser test ran the full crossing with simulation inputs.

| Round | Camp score | Finding and follow-up |
| --- | --- | --- |
| 1 | 8.5/10 | The first B prompt led to boat parts. Open Shore camp directly at the landing. Separate camp straps, supply slots and the two ranges. |
| 2 | 8.5/10 | A craft could fail after showing all green checks. Check space for the output before enabling Make and keep the recipe controls steady. |
| 3 | 8.8/10 | The notebook obscured changes and the second beach cropped stations. Show the whole beach after each camp action, add a facing label to the plan and return to the same page. |
| 4 | **9/10** | The reviewer upgraded to the ribbed hull, packed three stations while a forge stayed 14 m away, went back for the forge, moved all four and used them at Chopping Block. Their remaining concern was losing sight of the backpack on boarding. The boat status now shows the packed count and any pieces left ashore. |

The last change is a status line. The seated character still takes off the backpack. The rating applies to the portable workshop experience reviewed before this status line was added. Full-route balance, live multiplayer latency and audio mixing remain separate checks.

### Visual checks

The browser checks covered attached outlines at full and reduced resolution, a continuous zoom, distant crew at 1080p and 5120 × 2160, still terrain during play, and changing weather. The unlit canoe measured 4.49 against a test threshold of 4. Production captures of eleven scenes, including the four-person crew, a portage and the beacon, produced no WebGL errors.

### Frame timing

Local desktop Chromium with Metal at 1920 × 1080 on the highest quality ladder rung. Each sample measured 240 consecutive frame intervals after warm-up. The two builds used the same staged views. Times are in milliseconds.

| Scene | Earlier average fps | New average fps | Earlier 95th percentile | New 95th percentile |
| --- | ---: | ---: | ---: | ---: |
| Open water | 60 | 60 | 18.4 | 18.4 |
| Island | 60 | 60 | 17.7 | 18.1 |
| Fitted canoe | 60 | 60 | 18.2 | 17.3 |

The local shadow pass drew 132, 373 and 281 nearby trees in those scenes. Graphics settings selected 0, 1024 and 2048 pixels for off, low and high shadows. The scenes produced no WebGL errors. These short samples cover warmed gameplay on one machine. They do not measure cold loading, low-end devices, the camp notebook or four live clients. The main production JavaScript bundle is about 1.65 MB before compression, 519 kB gzipped. Vite flags its size.

## Next priorities

1. Time the opening and the first unsupplied bench with new players. Record how often they discover the correct ingredients without leaving the island.
2. Give remote stations a map marker with an owner and return bearing. The current list gives the island and distance.
3. Check the first load and sustained frame times on a second graphics device. Then verify the full co-op loop over a live connection, including simultaneous packing requests and a returning guest.
