#!/usr/bin/env bash
# Publishes the game at https://portage.sigouin.net/, the workbench page at https://portage.sigouin.net/workbench
# and the feedback page at https://portage.sigouin.net/feedback: the Cloudflare Pages project `portage`, its own
# site, apart from sigouin.net (moved off the main site's /portage/ folder in 2026-12; the old pages answer 404).
# It builds main at the site's root, tests the build under the new site's security policy (portage/site/_headers
# in the sigouin-net repo), copies it into that folder, runs its upload script (portage/deploy.sh), then checks that
# the live files are the built files and that two browsers share a canoe on the live game.
#
# The game is built with the relay turned on (PORTAGE_RELAY below): the lobby has "Host a crew" and "Join a crew",
# and friends join by a link. The relay is its own deploy (deploy/deploy-relay.sh) and must already answer at
# https://portage.sigouin.net/relay/health. To publish a game with no crew entries: take PORTAGE_RELAY and the
# relay checks out of this script.
#
#   bash deploy/deploy.sh --dry    everything up to and including the tests of the build, then stops: nothing is
#                                  written in sigouin-net and nothing is uploaded. Skips the relay's health check.
#                                  Runs on any branch (a --yes would stop off main, and says so).
#   bash deploy/deploy.sh --yes    publishes
#
# PORTAGE_SITE_REPO=<folder> points at another checkout of sigouin-net (default the real one), for a dry run
# against a worktree. The game is built from the checkout this script sits in.
#
# --yes needs Luc's go each time, and wrangler's browser login to Cloudflare. If the upload says a token is
# needed, the login has expired: run deploy/login.sh, approve in the browser, then run this again.
# Roll back: in sigouin-net, `git checkout <last good commit> -- portage/site` and
# `CONFIRM_DEPLOY=1 bash portage/deploy.sh`, or pick the previous deployment of the Pages project `portage` in
# the Cloudflare dashboard.
set -euo pipefail

# The checkout this script sits in: the game is built from there.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
SITE_REPO="${PORTAGE_SITE_REPO:-/Users/ls/Claude-Workspace/personal/sigouin-net}"
# The folder the Pages project `portage` is uploaded from. The game sits at its root; viewer/ (deploy-assets.sh),
# _headers and 404.html are not this script's and are never touched by it.
SITE="$SITE_REPO/portage/site"
HEADERS="$SITE/_headers"
LIVE=https://portage.sigouin.net/
# Where the game finds the relay: a path on the game's own host, so the security policy's 'self' covers it.
RELAY_PATH=/relay
RELAY_HEALTH="${LIVE%/}${RELAY_PATH}/health"
WORK="${TMPDIR:-/private/tmp/claude-501}/portage-deploy"
LOG="$WORK/deploy.log"

MODE="${1:-}"
if [ "$MODE" != "--yes" ] && [ "$MODE" != "--dry" ]; then
  printf 'This publishes the game to %s. Run again with --yes, or with --dry to build and test without publishing.\n' "$LIVE"
  exit 1
fi
mkdir -p "$WORK"
: > "$LOG"
fail() { printf 'STOPPED: %s\nLast lines of %s:\n' "$1" "$LOG" >&2; tail -n 15 "$LOG" >&2; exit 1; }
# Everything pending in the site folder that is not the game's own files: the viewer, the policy and the 404 page
# go up with every upload, so someone's uncommitted change there must not. If git fails, that reads as pending.
others_pending() { git -C "$SITE_REPO" status --porcelain -- portage/site/viewer portage/site/_headers portage/site/404.html portage/deploy.sh || printf 'git status failed\n'; }
# The whole site folder, to prove a dry run leaves it exactly as it found it.
site_folder() { { git -C "$SITE_REPO" status --porcelain -- portage; find "$SITE" -type f -exec shasum -a 256 {} + ; } | shasum -a 256 | cut -d' ' -f1; }

# Only a clean main goes live, and only onto a site folder with nothing else pending.
if [ "$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)" != main ]; then
  [ "$MODE" = "--dry" ] || fail "This checkout ($ROOT) is not on main."
  printf 'NOTE: a --yes would stop now: this checkout (%s) is not on main.\n' "$ROOT"
fi
[ -z "$(git -C "$ROOT" status --porcelain)" ] || fail "This checkout ($ROOT) has uncommitted changes."
[ -d "$SITE" ] || fail "There is no site folder at $SITE."
[ -f "$SITE/404.html" ] || fail "There is no 404.html in $SITE: without it Pages answers every unknown address with the game."
[ -x "$ROOT/game/node_modules/.bin/vite" ] || fail 'The game has no tools yet. Run: npm --prefix game ci'
if [ "$MODE" = "--yes" ]; then
  [ -z "$(others_pending)" ] || fail 'sigouin-net/portage has other uncommitted changes.'
fi
for block in / '/assets/*' /workbench /feedback; do
  grep -qxF "$block" "$HEADERS" || fail "$HEADERS has no $block block."
done
grep -q '^  Content-Security-Policy: ' "$HEADERS" || fail "$HEADERS has no security policy."
site_before="$(site_folder)"

# The relay's first line is its word that it is up. Its second line names its build, which this script does not need.
if [ "$MODE" = "--dry" ]; then
  printf 'NOTE: a dry run does not ask the relay at %s (a --yes does, and stops if it does not answer).\n' "$RELAY_HEALTH"
else
  [ "$(curl -s -m 10 "${RELAY_HEALTH}?fresh=$(date +%s)" | head -n 1)" = 'portage relay: ok' ] \
    || fail "The relay does not answer at $RELAY_HEALTH. Run deploy/deploy-relay.sh first."
fi

npm --prefix "$ROOT/game" run check --cache "$WORK/npmcache" -- --maxWorkers=2 >> "$LOG" 2>&1 || fail 'The tests failed.'
printf '1/6 tests pass (%s)\n' "$(grep -E '^ +Tests ' "$LOG" | tail -n 1 | sed 's/^ *//')"

DIST="$WORK/dist"
PORTAGE_RELAY="$RELAY_PATH" "$ROOT/game/node_modules/.bin/vite" build "$ROOT/game" --base=/ --outDir "$DIST" --emptyOutDir >> "$LOG" 2>&1 || fail 'The build failed.'
# The path is a quoted string in the bundle (the minifier may quote it with ", ' or a backtick).
grep -qE "[\"'\`]${RELAY_PATH}[\"'\`]" "$DIST"/assets/*.js && grep -q 'new WebSocket' "$DIST"/assets/*.js || fail 'The build has no relay in it: no "Host a crew" would show.'
# The game sits at the site's root: its page loads its files from /assets/, and nothing built names the old address.
grep -q '"/assets/' "$DIST/index.html" || fail 'The built page does not load its files from /assets/.'
# The public copy of the workbench page goes into the same folder, so it is tested, uploaded and hash-checked with the game.
node "$ROOT/hub/workbench.mjs" --out "$DIST" --public >> "$LOG" 2>&1 || fail 'The workbench page did not build.'
# The feedback page goes into the same folder, the same way.
node "$ROOT/hub/feedback.mjs" --out "$DIST" >> "$LOG" 2>&1 || fail 'The feedback page did not build.'
# Nothing built may point at the old addresses on the main site (its old game and asset viewer folders),
# which answer 404 now. The pattern is written with [.] and [-] so this script does not name them itself.
old="$(grep -rlE "sigouin[.]net/portage|[\"'\`]/portage/|/portage[-]assets" "$DIST" || true)"
[ -z "$old" ] || fail "A built file still names the old address: $(printf '%s' "$old" | tr '\n' ' ')"
# Search engines stay out of every page, as they did at the old address (a meta tag in each page).
for page in index.html workbench.html feedback.html; do
  grep -q '<meta name="robots" content="noindex"' "$DIST/$page" || fail "$page does not ask search engines to stay out."
done
# The viewer, the policy and the 404 page are not the game's: the build must not make any of them.
for theirs in viewer _headers 404.html; do
  [ ! -e "$DIST/$theirs" ] || fail "The build made $theirs, which is not the game's to write."
done
printf '2/6 built commit %s, the workbench page (%s) and the feedback page (%s)\n' "$(git -C "$ROOT" rev-parse --short HEAD)" "$(grep -E 'workbench\.html [0-9]+ steps' "$LOG" | tail -n 1 | sed -E 's/^.*workbench\.html (.*): .*$/\1/')" "$(grep -E 'feedback\.html [0-9]+ notes' "$LOG" | tail -n 1 | sed -E 's/^.*feedback\.html (.*): .*$/\1/')"

node "$ROOT/deploy/smoke.mjs" local "$DIST" "$HEADERS" >> "$LOG" 2>&1 || fail "The build does not run under the site's security policy."
node "$ROOT/deploy/smoke-workbench.mjs" local "$DIST" "$HEADERS" >> "$LOG" 2>&1 || fail "The workbench page fails under the site's security policy."
node "$ROOT/deploy/smoke-feedback.mjs" local "$DIST" "$HEADERS" >> "$LOG" 2>&1 || fail "The feedback page fails under the site's security policy."
printf "3/6 the build runs under the site's security policy (%s)\n" "$(grep -E '^local:' "$LOG" | tail -n 1)"

if [ "$MODE" = "--dry" ]; then
  [ "$site_before" = "$(site_folder)" ] || fail 'sigouin-net/portage changed during a dry run. It must not.'
  [ -z "$(others_pending)" ] || printf 'NOTE: a --yes would stop now: sigouin-net/portage has other uncommitted changes.\n'
  printf 'DRY RUN: stopped here. Nothing was written in %s and nothing was uploaded. The build is in %s\n' "$SITE" "$DIST"
  exit 0
fi

# The whole site folder is uploaded, so nothing else may have turned up in it while the tests ran.
[ -z "$(others_pending)" ] || fail 'sigouin-net/portage has other uncommitted changes.'
rsync -a --delete --exclude '/viewer/' --exclude '/_headers' --exclude '/404.html' "$DIST/" "$SITE/"
CONFIRM_DEPLOY=1 bash "$SITE_REPO/portage/deploy.sh" >> "$LOG" 2>&1 || fail 'The upload to Cloudflare failed.'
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
  # -L: Cloudflare Pages answers workbench.html with a redirect to /workbench, and feedback.html with one to /feedback.
  # One file can lag at Cloudflare's edge after the page itself is new (seen twice, 2026-11-16): up to 2 minutes a file.
  live_hash=''
  for attempt in $(seq 1 12); do
    live_hash="$(curl -sL -m 60 "${LIVE}${relative}" | shasum -a 256 | cut -d' ' -f1)" || true
    [ "$local_hash" = "$live_hash" ] && break
    sleep 10
  done
  [ "$local_hash" = "$live_hash" ] || fail "Live file differs from the build: $relative"
done < <(find "$DIST" -type f)
printf '5/6 live files match the build: page %s, %s files\n' "${want:0:16}" "$(find "$DIST" -type f | wc -l | tr -d ' ')"

node "$ROOT/deploy/smoke.mjs" live "$LIVE" >> "$LOG" 2>&1 || fail 'The live game failed its smoke test.'
printf '6/6 the live game starts, takes a click and a key press (%s)\n' "$(grep -E '^live:' "$LOG" | tail -n 1)"
node "$ROOT/deploy/smoke-workbench.mjs" live "$LIVE" >> "$LOG" 2>&1 || fail 'The live workbench page failed its smoke test.'
printf '     and the live workbench page reads on a phone-sized screen (%s)\n' "$(grep -E '^live workbench:' "$LOG" | tail -n 1)"
node "$ROOT/deploy/smoke-feedback.mjs" live "$LIVE" >> "$LOG" 2>&1 || fail 'The live feedback page failed its smoke test.'
printf '     and the live feedback page reads on a phone-sized screen, scripts on and off (%s)\n' "$(grep -E '^live feedback:' "$LOG" | tail -n 1)"
node "$ROOT/deploy/smoke-crew.mjs" "$LIVE" >> "$LOG" 2>&1 || fail 'Two browsers could not share a canoe on the live game.'
printf '     and two browsers share a canoe by an invite link (%s)\n' "$(grep -E '^crew:' "$LOG" | tail -n 1)"
printf 'LIVE: %s, %sworkbench and %sfeedback\n' "$LIVE" "$LIVE" "$LIVE"
printf 'Now commit sigouin-net: git -C %s add portage/site, then commit.\n' "$SITE_REPO"
