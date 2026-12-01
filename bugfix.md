##Bugfixes for Portage

Crossed off = built, tested, reviewed and **live** at sigouin.net/portage since 2026-11-13 evening (Version 1.0.320).
Every item is live. Two small fixes from the review wait for the next round: the Z on the take-back note reads as a 2, and a stack dropped just before a capsize dodges the capsize.

- ~~Collision on everything on the islands~~
- ~~Canoe rowing arms go into canoe~~
- ~~sleep is at the campfire not the tent~~
- ~~island names should only show when you are at the shore/in the canoe~~
- ~~the map needs to be like a real map of the lake/world in circular shape with fog of war. the area is shared between the group.~~
- ~~1 time items should be buildable somehow if lost or completed before the quest.~~
- ~~the arm animation on rowing goes backwards.~~
- ~~the artwork is fantastic but i have the crappy outline on the character and  it should be super sharp and top tier.~~
- ~~the character movement on land needs complete rework i don't need to have the paddle with me.~~
- ~~inventory, the description of the item should not be there, only when you click on it to get more info.~~ (maybe down the pipe we show a hidden prewview of what it could be used for? this is a idea) ← *idea only, not built*
- ~~Health bottom left, quest top left, mini map top right.~~
- ~~auto row the canoe with Q~~
- ~~both crafting menus don't need to put text of whats missing just the icons are fine.~~
- ~~i think when we have the tool in our hand thats what the character have in theri hand.~~
- ~~you should be able to stow gear to boat from anywhere is the boat is at the same island. also you should be able to craft from anywhere as long as its on your character or on the boat and the boat is at the island.~~
- ~~is the storage on the canoe scaled when theres more players?~~ → *answered: no. Hulls hold 8, 8, 12 and 16 stacks whatever the crew. The new chests take it to 40.*
- ~~add a red ! on the left of the craftable item if its quest related (and your own that quest).~~
- ~~campfire smoke is is really bad just remove it.~~
- ~~"F Use the bench" prompt at the stump~~
  ~~that opens crafting. Want it added to your bugfix list?~~
- ~~in the asset viewer (sigouin.net/portage-assets), show for each item where to find it and what it's used for, so it works as a guide.~~


##Round 2

- ~~Any tree/collectable on island should be able to count/usable for trees/rocks whatever. example spruce theres a bunch of treee but not usable~~
- ~~whats the respawn rate on collectables~~ → *answered: everything that refills now comes back in 10 minutes.*
- ~~track multiples quests at once~~
- ~~on the loading screen is there a way it can preview your boats look from the last save you played?~~
- ~~is there a way that we can add a feedback menu somewhere so play testers can put their requests and then your able to read them somehow?~~ → *live. Read the notes with `bash portage/deploy/read-feedback.sh`.*


##Round 3
- ~~Different ui menus for each builable on the boat when riding outside of a island. when you tap B at the top there should be a icon for each buildable that you need to craft things. you can use those those menus when swiming on the boat.~~

- ~~dont show the items that need workbench, fire forge if you need that to craft it.~~
- ~~the inventory should be icons only with x# of items in a grid form still keep left bag right boat. the stow all should be at the top with a Icon instead of text. same with the scoop water make a bucket scoop icon. Tool belt should be right top of the inventory menu and should be able to move them to whichever number we want.~~
- ~~shift+click to stow that item into the boat/ same thing from boat to bag.~~
- ~~hover+q to drop~~
- ~~map be able to ping things and we see a beam of light depending on charater color showing in the real world.~~
- ~~make buildable chests up to 4 to get more storage on the boat make each more and more expensive basically cargo rack but x3 more with each getting more expensive.~~
- ~~character need to jump~~
- ~~we need nice animations in the middle of the screen when getting to a new POI~~


##Round 4
*From the game's Feedback menu and from chat, 2026-11-13 evening. Luc said "yes to all". Crossed off = built, tested, reviewed and **live** since 2026-11-14 11:25 (Version 1.0.410).*

- ~~the rowing animation is really buggy.~~ *(feedback #6, bug, sent on the water in The Shallows, Leaky canoe)*
- ~~you can still walk through some things, like the fishing, the water container, also the fire you cant interact with it?~~ *(feedback #3, bug, Home Knoll)*
- ~~The craft menu with c should only show you what you can craft without the benchs/tools~~ *(feedback #4, idea)*
- ~~the outling should be full and not kinda drawn on is that doable?~~ *(feedback #5. Doable. Four samples were built; Luc picked C, 2026-11-14: "full border on the outline i think it was C". Live: C is the game's pen.)*
- ~~the main menu, i know you put a picture of the canon thats live but is it possible to make the video portion where its floating around can you put it there?~~ *(chat. Yes: your saved canoe in the scene that drifts behind the menu.)*
- ~~*Left from the second review, "we can do the Z later": the Z on the take-back note reads as a 2, and a stack dropped just before a capsize dodges the capsize.*~~ *(live: Z, I and 5 are drawn so they read right; a capsize ends the take-back)*
- ~~on the inventory menu, it should have a info screen on the right of the inventory, and when you hover of a item it shows the details. also need to fix the clicking and open the bigger screen there. something to tinker with~~ *(feedback #9, idea. Luc in chat: "it makes the inventory cluthered since it opens the details there. i think clicking on it open a small hover menu to either eat or drop." A click opens a small menu at the item.)*
- ~~speaking of that have we though about dropping/trading materiels for multiplayer?~~ *(chat. Not built before. Of three choices Luc picked "i like the give": a Give line in the item's click menu, for a crewmate standing close.)*
- *Character select (asked of the second orchestrator): "4 totally different characters". The review found all four in the same coat. Luc, 2026-11-14: "Yes to the coats": each gets their own coat, only the hat or scarf follows the seat. Live.*

##Round 5
*Luc's open calls from round 4's review, 2026-11-14: "spin a headless opus agent for all of these on high effort". Crossed off = built, tested, reviewed and **live** since 2026-11-14 16:47 (Version 1.0.424).*

- ~~#8 the crafting row names the thing twice ("name, then name x1")~~ *(live: a row names its thing once; the count shows only when more than one is made; Boil water still says Clean water)*
- ~~#7 add full screen capability~~ *(live: a "Full screen" line under Settings in the lobby and on the pause card; F11 still works)*
- ~~In a crew, an open sheet hides the health bars while the game runs on~~ *(live: a slim health row stays bottom left behind any sheet; alone, as before)*
- ~~Under outline C the paddles read as black sticks~~ *(live: thin things keep the old fine line under C, so a paddle is brown wood)*
- *Kept as they were, on the review's advice: the fire and bench cards in C at a camp, and "Room for 7" on Stow.*
- *Open, Luc's call: under C a figure's arms and legs now take the thin line beside a bold head (`scratch/portage/review-r5/shots/crop-island-c-trees.png`); a real Esc in full screen on his Mac; "Boil water Clean water" with no colon; the map sheet 12 px over the tool belt at 1366 (older).*

##Round 6
*From the Feedback menu, 2026-11-14 evening (notes #10 to #12). Luc: "yeah". Nothing built yet.*
*2026-11-14 21:20: #11 and #12 are fixed on branch `r6-guest` (`3eab576`, lane `scratch/portage/wt/loading`), each with a test that failed first. Unit suite 2598 passed. Not done: browser specs, a look in two real browsers, merge, deploy. The graphics card warning is not built.*

- #12 "i switched tabs and now i can't move my character" (crew of 2, Luc was the guest). *Likely cause, read from the code, not reproduced: a guest hidden over 10 s is marked away; on return it knocks, and an input still numbered from before the gap reaches the host after the new sitting starts (`net/host.ts` `join`, `net/walk.ts` `WalkTimeline.heard`). The host then counts the guest's walk as already walked up to the old step count, so the guest stands until its new count catches up: as long as it had played.*
- #11 "when in friend lobby all character movements don't animate" (crew of 2). *Luc was the guest, and it was on his side only. Likely cause, read from the code, not reproduced: the look stops its paint clock on any frame where the state is a new object (`look/world-view.ts` `sync`, `jumped = state !== this.state`). A guest's view is a new object on most frames (`net/guest.ts` `view`), so on a guest the figures get no stride or stroke and the water's clock stands still too.*
- A warning in the lobby when the browser is not using the graphics card (note #10: a friend at 1 fps on a gaming PC, fixed by turning on hardware acceleration). *Built on `gpu-warn` and **live** 2026-11-15 08:58 in Version 1.0.477 (`a600ce3`): a note on the main menu and the join card, forced by `&card=soft`. Never seen on a real software-drawn Chrome: a friend's PC is the test.*
- Kick (Luc, 2026-11-14 21:25: "i need a 911 fix for the lobby, the host needs to be able to kick inactive players"; his calls: figure gone, items stay, anyone but the host). *Built on `r6-guest` (`72a2f36`): a list of crewmates on the host's Crew room sheet, each with "Take out" and a yes first. Their backpack goes to the canoe's cargo, then crewmates' backpacks (there is no pile on the ground in this game); what fits nowhere is lost and counted. Unit suite 2604 of 2605, the one a bot test that timed out on a busy Mac and passes alone. Not done: a look at the sheet in a browser, browser specs, merge, deploy. The character database is for later (Luc).*
- *2026-11-14 22:09: #11, #12 and the kick are **live** as Version 1.0.430 (`b5035ff`, deploy 17, page `5824faa43fb93c00`, `https://2ee33815.sigouin-net.pages.dev`). The deploy's own run: 2605 unit tests passed, live files match, two browsers shared a canoe. Luc played it with a friend and said "all is good". Browser specs were not rerun. Not pushed to GitHub. Still open here: the graphics card warning.*

- *2026-11-15 08:58, Version 1.0.477 (`a600ce3`): three more things live. (1) Each guest keeps their own pack and meters in their own browser (live since 1.0.448, 2026-11-14 23:40; Luc: "option 2 is best, its a small game noone will be duping"). (2) The kick changed: Luc's first call was "items stay" (the pack went into the canoe); with packs kept in each guest's browser that made the things exist twice, and on 2026-11-14 23:17 he took "his alone": the pack goes with the player, the canoe gains nothing. The cost he accepted: a guest in a private window loses the pack when taken out. (3) The pen is `calm-hull` (Luc: "when zoomed in all the way the outline is perfect. but as soon as you zoom out a bit or you change the angle the outline gets all weird"; his pick "1", ship as shown, after seeing `scratch/portage/pen-far/everyday.html`). Open from that work, his to raise: the big-screen blur (on a 2x screen the quality ladder can draw the world at half size; the frame-rate read-out now names the rung), a figure's thin line beside the world's heavy one ashore, and crawl in motion, which no still could show.*
