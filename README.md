# Portage

Your brother Tom is missing. Follow his jars north through the lakes, patch your canoe and bring him home. Paddle solo or share a canoe with up to three friends.

[Play Portage](https://portage.sigouin.net/) · [Workbench](https://portage.sigouin.net/workbench) · [December review](docs/portage-review/index.html)

![The lobby](docs/portage-review/frames/desk.jpg)
![First Fire](docs/portage-review/frames/home.jpg)
![Carrying the canoe](docs/portage-review/frames/carry.jpg)

## Playing on desktop

- Use the mouse to look, W to paddle, F to interact, R to bail and H to lift or set down a beached canoe. M opens the map, J the quest log and Esc the menu.
- Open the inventory with Tab to see your meters and tool belt. Pick food or water in your pack or nearby cargo, then pick a quick slot. Keys 1–5 use those supplies. Each paddler keeps their own shortcuts.
- Open the notebook with K to read Tom’s letters or listen to them. Choose Places to see the arrival card for any place your crew has visited.
- Explore 25 named landings, 27 jars, 12 main quests and 15 side quests. South of Pointer Landing, the first stretch of the Hourglass Carry earns the crew two smoked fish.
- Share tools, upgrade four hull tiers and fit 19 attachments. The host keeps the crew save. Back up a slot before clearing browser data.

## Run it

Needs Node 22.12 or newer (built and tested on Node 26).

```
npm ci --prefix game
npm run dev --prefix game
```

Then open http://localhost:5220. How to Play is in the lobby menu.

For local co-op, start the relay on port 8791 in a second terminal. Host a crew in the lobby and open each invite in a separate browser profile.

```
npm ci --prefix relay
npm run dev --prefix relay
```

Publish: `bash deploy/deploy.sh --yes` builds, tests and uploads to portage.sigouin.net, then checks the live copy. Luc's go is needed each time. `--dry` builds and tests only.

Checks:

```
npm run check --prefix game     # typecheck and unit tests
npm ci --prefix e2e
npm test --prefix e2e           # browser tests, needs the dev server running
```

## Where things are

| Path | What |
|---|---|
| `BRIEF.md` | The original November design brief |
| `PROMPT.md` | The original ask |
| `game/src/sim/` | The rules engine. Runs with no screen, same inputs give the same game |
| `game/src/look/` | The Ink & Wash look. See `game/LOOK.md` |
| `game/src/interface/` | Lobby, menus and HUD |
| `game/src/client/` | Input, camera, saves, and the glue between the three above |
| `e2e/` | Browser tests that press real keys |
| `hub/` | Builds a static site with the game and the reports |

## Bugs and ideas

Open an issue. Say what you did, what you saw, and your window size if it is about the picture.

## Fonts

IM Fell English and Kalam, both under the SIL Open Font Licence. See `game/src/interface/fonts/NOTICE.md`.
