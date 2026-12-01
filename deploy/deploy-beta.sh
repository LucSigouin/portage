#!/usr/bin/env bash
# Publishes the beta: the game at https://sigouin.net/portage-beta/, its own workbench page at
# https://sigouin.net/portage-beta/workbench and its map viewer (the country room, read-only, no pins) at
# https://sigouin.net/portage-beta/viewer. The live game at /portage/ is NOT built and NOT changed by this:
# only the folder site/portage-beta/ is replaced.
#
# It builds the branch main as the beta (PORTAGE_CHANNEL=beta: its own storage names, its own co-op version,
# see game/src/channel.ts), tests the build under sigouin.net's security policy, copies it into the sigouin.net
# site folder, runs that site's own deploy script, then checks that the live files are the built files and that
# the live game page is the same as before.
#
#   bash deploy/deploy-beta.sh --dry    everything up to and including the tests of the build, then stops:
#                                       nothing is written in sigouin-net and nothing is uploaded
#   bash deploy/deploy-beta.sh --yes    publishes
#
# --yes needs Luc's go each time, and wrangler's browser login to Cloudflare (see deploy/login.sh).
# The beta uses the live relay (/portage/relay), which must already answer. No feedback page in the beta.
# Take it down: delete sigouin-net/site/portage-beta and run sigouin-net/deploy/deploy.sh.
set -euo pipefail

# The checkout this script sits in: the beta is built from there, and only from its branch main (dev-map until the cleanup of 2026-12-01).
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
BRANCH=main
SITE=/Users/ls/Claude-Workspace/personal/sigouin-net
BASE=/portage-beta/
LIVE="https://sigouin.net${BASE}"
GAME_LIVE=https://sigouin.net/portage/
# Where the game finds the relay: the live game's, so no relay deploy is needed.
RELAY_PATH=/portage/relay
WORDS="$ROOT/hub/workbench-beta.json"
WORK="${TMPDIR:-/private/tmp/claude-501}/portage-beta-deploy"
LOG="$WORK/deploy.log"

MODE="${1:-}"
if [ "$MODE" != "--yes" ] && [ "$MODE" != "--dry" ]; then
  printf 'This publishes the beta to %s. Run again with --yes, or with --dry to build and test without publishing.\n' "$LIVE"
  exit 1
fi
mkdir -p "$WORK"
: > "$LOG"
fail() { printf 'STOPPED: %s\nLast lines of %s:\n' "$1" "$LOG" >&2; tail -n 15 "$LOG" >&2; exit 1; }
# Everything pending in the site folder but the beta's own folder. The site's _headers counts: it holds the security
# policy of the whole site, the live game's included, so someone's uncommitted change there must not go up with the beta.
# If git itself fails, that reads as pending, never as clean.
site_pending() { git -C "$SITE" status --porcelain -- site ':!site/portage-beta' || printf 'git status failed\n'; }

# Only a clean main is the beta.
[ "$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)" = "$BRANCH" ] || fail "This checkout ($ROOT) is not on $BRANCH."
[ -z "$(git -C "$ROOT" status --porcelain)" ] || fail "This checkout ($ROOT) has uncommitted changes."
# And only onto a sigouin.net folder with nothing else pending: the upload sends the whole site.
if [ "$MODE" = "--yes" ]; then
  [ -z "$(site_pending)" ] || fail 'sigouin-net/site has other uncommitted changes.'
fi
for block in "$BASE" "${BASE}assets/*" "${BASE}workbench" "${BASE}viewer"; do
  grep -qxF "$block" "$SITE/site/_headers" || fail "sigouin-net/site/_headers has no $block block."
done
# The one folder of the site this script ever writes. A dry run must leave it exactly as it found it.
beta_folder() { { git -C "$SITE" status --porcelain -- site/portage-beta; if [ -d "$SITE/site/portage-beta" ]; then find "$SITE/site/portage-beta" -type f -exec shasum -a 256 {} + ; fi; } | shasum -a 256 | cut -d' ' -f1; }
site_before="$(beta_folder)"

# The relay's first line is its word that it is up.
[ "$(curl -s -m 10 "https://sigouin.net${RELAY_PATH}/health?fresh=$(date +%s)" | head -n 1)" = 'portage relay: ok' ] \
  || fail 'The relay does not answer on the site. Run deploy/deploy-relay.sh from main first.'

npm --prefix "$ROOT/game" run check --cache "$WORK/npmcache" >> "$LOG" 2>&1 || fail 'The tests failed.'
printf '1/6 tests pass (%s)\n' "$(grep -E '^ +Tests ' "$LOG" | tail -n 1 | sed 's/^ *//')"

DIST="$WORK/dist"
PORTAGE_RELAY="$RELAY_PATH" PORTAGE_CHANNEL=beta "$ROOT/game/node_modules/.bin/vite" build "$ROOT/game" --base="$BASE" --outDir "$DIST" --emptyOutDir >> "$LOG" 2>&1 || fail 'The build failed.'
grep -q "$RELAY_PATH" "$DIST"/assets/*.js && grep -q 'new WebSocket' "$DIST"/assets/*.js || fail 'The build has no relay in it: no "Host a crew" would show.'
# The build must be the beta, walled off from the live game that shares its site.
grep -q '<title>Portage beta</title>' "$DIST/index.html" || fail 'The built page is not titled "Portage beta": this is not a beta build.'
grep -q '<meta name="robots" content="noindex"' "$DIST/index.html" || fail 'The built page does not ask search engines to stay out.'
grep -q "\"${BASE}assets/" "$DIST/index.html" || fail "The built page does not load its files from ${BASE}assets/."
# The storage names are joined when the game runs, so no search of the built files can tell a beta from a live build.
# The guards are the title check above and the smoke test below, which watches the names a real browser stores.
# The beta's own workbench page goes into the same folder, so it is tested, uploaded and hash-checked with the game.
node "$ROOT/hub/workbench.mjs" --words "$WORDS" --out "$DIST" --public >> "$LOG" 2>&1 || fail 'The workbench page did not build.'
if grep -q '^\[workbench\] WARNING' "$LOG"; then fail 'The workbench page built with a warning.'; fi
# The beta's map viewer goes into the same folder last: viewer.html (served at /portage-beta/viewer) and its files
# under assets/. It never replaces a file the game or the workbench made, so the game's page must be the same after.
game_page="$(shasum -a 256 < "$DIST/index.html" | cut -d' ' -f1)"
node "$ROOT/deploy/build-beta-viewer.mjs" "$DIST" "$WORK/viewer" >> "$LOG" 2>&1 || fail 'The map viewer did not build.'
[ "$game_page" = "$(shasum -a 256 < "$DIST/index.html" | cut -d' ' -f1)" ] || fail "The map viewer's build changed the game's page."
# The pins are the dev server's alone: no built file may hold a word of the pin panel or its endpoint.
node "$ROOT/deploy/check-pin-words.mjs" "$DIST" >> "$LOG" 2>&1 || fail 'A built file holds pin code (see the pin words in the log).'
printf '2/6 built commit %s as the beta, its workbench page (%s) and its map viewer (%s)\n' "$(git -C "$ROOT" rev-parse --short HEAD)" "$(grep -E 'workbench\.html [0-9]+ steps' "$LOG" | tail -n 1 | sed -E 's/^.*workbench\.html (.*): .*$/\1/')" "$(grep -E '^built the beta.s map viewer:' "$LOG" | tail -n 1 | sed -E 's/^built the beta.s map viewer: (viewer\.html and [0-9]+ more files).*$/\1/')"
printf '     and no built file holds pin code (%s)\n' "$(grep -E '^pin words:' "$LOG" | tail -n 1)"

SMOKE_BASE="$BASE" SMOKE_KEYS=portage-beta. SMOKE_TITLE='Portage beta' node "$ROOT/deploy/smoke.mjs" local "$DIST" "$SITE/site/_headers" >> "$LOG" 2>&1 || fail "The build does not run under sigouin.net's security policy."
SMOKE_BASE="$BASE" SMOKE_WORDS="$WORDS" node "$ROOT/deploy/smoke-workbench.mjs" local "$DIST" "$SITE/site/_headers" >> "$LOG" 2>&1 || fail "The workbench page fails under sigouin.net's security policy."
printf "3/6 the build runs under sigouin.net's security policy (%s)\n" "$(grep -E '^local:' "$LOG" | tail -n 1)"
printf '     and its workbench page reads on a phone-sized screen (%s)\n' "$(grep -E '^local workbench:' "$LOG" | tail -n 1)"
node "$ROOT/deploy/smoke-beta-viewer.mjs" local "$DIST" "$SITE/site/_headers" >> "$LOG" 2>&1 || fail "The map viewer fails under sigouin.net's security policy."
printf '     and its map viewer draws the country and flies, read-only (%s)\n' "$(grep -E '^local viewer:' "$LOG" | tail -n 1)"

if [ "$MODE" = "--dry" ]; then
  [ "$site_before" = "$(beta_folder)" ] || fail 'sigouin-net/site/portage-beta changed during a dry run. It must not.'
  [ -z "$(site_pending)" ] || printf 'NOTE: a --yes would stop now: sigouin-net/site has other uncommitted changes.\n'
  printf 'DRY RUN: stopped here. Nothing was written in sigouin-net and nothing was uploaded. The build is in %s\n' "$DIST"
  exit 0
fi

# The whole site is uploaded, so nothing else may have turned up in it while the tests ran.
[ -z "$(site_pending)" ] || fail 'sigouin-net/site has other uncommitted changes.'
game_before="$(curl -s -m 20 "${GAME_LIVE}?fresh=$(date +%s)" | shasum -a 256 | cut -d' ' -f1)" || fail 'The live game page did not answer.'
rsync -a --delete "$DIST/" "$SITE/site/portage-beta/"
CONFIRM_DEPLOY=1 bash "$SITE/deploy/deploy.sh" >> "$LOG" 2>&1 || fail 'The upload to Cloudflare failed.'
printf '4/6 uploaded (%s)\n' "$(grep -E '^Deployment URL:' "$LOG" | tail -n 1)"

# The deploy is done when the live page is the built page. Pages can take a few minutes.
want="$(shasum -a 256 < "$DIST/index.html" | cut -d' ' -f1)"
got=''
for attempt in $(seq 1 30); do
  # A try that fails is one try lost, not the end: the compare below judges.
  got="$(curl -s -m 20 "${LIVE}?fresh=$(date +%s)" | shasum -a 256 | cut -d' ' -f1)" || true
  [ "$got" = "$want" ] && break
  sleep 10
done
[ "$got" = "$want" ] || fail "The live page never matched the build (want ${want:0:16}, got ${got:0:16})."

while IFS= read -r file; do
  relative="${file#"$DIST"/}"
  [ "$relative" = index.html ] && continue
  local_hash="$(shasum -a 256 < "$file" | cut -d' ' -f1)"
  # -L: Cloudflare Pages answers workbench.html with a redirect to /portage-beta/workbench.
  # One file can lag at Cloudflare's edge after the page itself is new (seen twice, 2026-11-16): up to 2 minutes a file.
  live_hash=''
  for attempt in $(seq 1 12); do
    live_hash="$(curl -sL -m 60 "${LIVE}${relative}" | shasum -a 256 | cut -d' ' -f1)" || true
    [ "$local_hash" = "$live_hash" ] && break
    sleep 10
  done
  [ "$local_hash" = "$live_hash" ] || fail "Live file differs from the build: $relative"
done < <(find "$DIST" -type f)
game_after="$(curl -s -m 20 "${GAME_LIVE}?fresh=$(date +%s)" | shasum -a 256 | cut -d' ' -f1)" || fail 'The live game page did not answer after the upload.'
[ "$game_before" = "$game_after" ] || fail "The live game page changed (${game_before:0:16} to ${game_after:0:16}). It must not."
printf '5/6 live files match the build: page %s, %s files. The live game page is unchanged (%s).\n' "${want:0:16}" "$(find "$DIST" -type f | wc -l | tr -d ' ')" "${game_after:0:16}"

SMOKE_KEYS=portage-beta. SMOKE_TITLE='Portage beta' node "$ROOT/deploy/smoke.mjs" live "$LIVE" >> "$LOG" 2>&1 || fail 'The live beta failed its smoke test.'
printf '6/6 the live beta starts, takes a click and a key press (%s)\n' "$(grep -E '^live:' "$LOG" | tail -n 1)"
SMOKE_WORDS="$WORDS" node "$ROOT/deploy/smoke-workbench.mjs" live "$LIVE" >> "$LOG" 2>&1 || fail "The live beta's workbench page failed its smoke test."
printf '     and its live workbench page reads on a phone-sized screen (%s)\n' "$(grep -E '^live workbench:' "$LOG" | tail -n 1)"
node "$ROOT/deploy/smoke-crew.mjs" "$LIVE" >> "$LOG" 2>&1 || fail 'Two browsers could not share a canoe on the live beta.'
printf '     and two browsers share a canoe by an invite link (%s)\n' "$(grep -E '^crew:' "$LOG" | tail -n 1)"
node "$ROOT/deploy/smoke-beta-viewer.mjs" live "$LIVE" >> "$LOG" 2>&1 || fail "The live beta's map viewer failed its smoke test."
printf '     and its live map viewer draws the country and flies, read-only (%s)\n' "$(grep -E '^live viewer:' "$LOG" | tail -n 1)"
printf 'LIVE: %s, %sworkbench and %sviewer\n' "$LIVE" "$LIVE" "$LIVE"
# The live game's deploy.sh counts site/portage-beta as someone else's pending change and stops until this is done.
printf 'Now commit sigouin-net: git -C %s add site/portage-beta, then commit.\n' "$SITE"
