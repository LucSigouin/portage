#!/usr/bin/env bash
# Publishes the asset viewer at https://portage.sigouin.net/viewer/ (the Pages project `portage`, beside the game).
# The game is NOT built and NOT changed by this: only the folder portage/site/viewer/ of sigouin-net is replaced.
# It builds the viewer, tests the build under the site's security policy (portage/site/_headers), copies it into
# the site folder, runs the site's upload script (portage/deploy.sh), then checks the live files are the built
# files and that the live game page is the same as before.
#
#   bash deploy/deploy-assets.sh --dry    everything up to and including the tests of the build, then stops:
#                                         nothing is written in sigouin-net and nothing is uploaded.
#                                         Runs on any branch (a --yes would stop off main, and says so).
#   bash deploy/deploy-assets.sh --yes    publishes
#
# PORTAGE_SITE_REPO=<folder> points at another checkout of sigouin-net (default the real one), for a dry run
# against a worktree. The viewer is built from the checkout this script sits in.
#
# --yes needs Luc's go each time, and wrangler's browser login to Cloudflare (see deploy/login.sh).
# Take it down: in sigouin-net delete portage/site/viewer and the /viewer/ blocks in portage/site/_headers, then
# run `CONFIRM_DEPLOY=1 bash portage/deploy.sh`. Or pick the previous deployment of the Pages project `portage`.
set -euo pipefail

# The checkout this script sits in: the viewer is built from there.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
SITE_REPO="${PORTAGE_SITE_REPO:-/Users/ls/Claude-Workspace/personal/sigouin-net}"
SITE="$SITE_REPO/portage/site"
HEADERS="$SITE/_headers"
GAME_LIVE=https://portage.sigouin.net/
LIVE="${GAME_LIVE}viewer/"
WORK="${TMPDIR:-/private/tmp/claude-501}/portage-assets-deploy"
LOG="$WORK/deploy.log"

MODE="${1:-}"
if [ "$MODE" != "--yes" ] && [ "$MODE" != "--dry" ]; then
  printf 'This publishes the asset viewer to %s. Run again with --yes, or with --dry to build and test without publishing.\n' "$LIVE"
  exit 1
fi
mkdir -p "$WORK"
: > "$LOG"
fail() { printf 'STOPPED: %s\nLast lines of %s:\n' "$1" "$LOG" >&2; tail -n 15 "$LOG" >&2; exit 1; }
# Everything pending in the site folder but the viewer's own: the whole folder goes up with the upload.
# If git fails, that reads as pending.
others_pending() { git -C "$SITE_REPO" status --porcelain -- portage ':!portage/site/viewer' || printf 'git status failed\n'; }
# The whole site folder, to prove a dry run leaves it exactly as it found it.
site_folder() { { git -C "$SITE_REPO" status --porcelain -- portage; find "$SITE" -type f -exec shasum -a 256 {} + ; } | shasum -a 256 | cut -d' ' -f1; }

if [ "$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)" != main ]; then
  [ "$MODE" = "--dry" ] || fail "This checkout ($ROOT) is not on main."
  printf 'NOTE: a --yes would stop now: this checkout (%s) is not on main.\n' "$ROOT"
fi
[ -z "$(git -C "$ROOT" status --porcelain)" ] || fail "This checkout ($ROOT) has uncommitted changes."
[ -d "$SITE" ] || fail "There is no site folder at $SITE."
[ -x "$ROOT/game/node_modules/.bin/vitest" ] || fail 'The game has no tools yet. Run: npm --prefix game ci'
if [ "$MODE" = "--yes" ]; then
  [ -z "$(others_pending)" ] || fail 'sigouin-net/portage has other uncommitted changes (commit the game deploy first).'
  # The viewer sits beside the game: without the game at the root its screen links would lead nowhere.
  [ -f "$SITE/index.html" ] || fail 'There is no game in the site folder yet. Deploy the game first (deploy/deploy.sh).'
fi
for block in /viewer/ '/viewer/assets/*'; do
  grep -qxF "$block" "$HEADERS" || fail "$HEADERS has no $block block."
done
grep -q '^  Content-Security-Policy: ' "$HEADERS" || fail "$HEADERS has no security policy."
site_before="$(site_folder)"

"$ROOT/game/node_modules/.bin/vitest" run --root "$ROOT/game" tests/viewer --maxWorkers=2 >> "$LOG" 2>&1 || fail "The viewer's tests failed."
printf "1/5 the viewer's tests pass (%s)\n" "$(grep -E '^ +Tests ' "$LOG" | tail -n 1 | sed 's/^ *//')"

DIST="$WORK/dist"
node "$ROOT/deploy/build-assets.mjs" "$DIST" >> "$LOG" 2>&1 || fail 'The build failed.'
grep -q '"/viewer/assets/' "$DIST/index.html" || fail 'The built page does not load its files from /viewer/assets/.'
grep -q '<meta name="robots" content="noindex"' "$DIST/index.html" || fail 'The built page does not ask search engines to stay out.'
# Nothing built may point at the old addresses on the main site, which answer 404 now ([.] and [-]: see deploy.sh).
old="$(grep -rlE "sigouin[.]net/portage|[\"'\`]/portage/|/portage[-]assets" "$DIST" || true)"
[ -z "$old" ] || fail "A built file still names the old address: $(printf '%s' "$old" | tr '\n' ' ')"
printf '2/5 built the viewer from commit %s (%s files)\n' "$(git -C "$ROOT" rev-parse --short HEAD)" "$(find "$DIST" -type f | wc -l | tr -d ' ')"

node "$ROOT/deploy/smoke-assets.mjs" local "$DIST" "$HEADERS" >> "$LOG" 2>&1 || fail "The viewer does not run under the site's security policy."
printf "3/5 the build runs under the site's security policy (%s)\n" "$(grep -E '^local assets:' "$LOG" | tail -n 1)"

if [ "$MODE" = "--dry" ]; then
  [ "$site_before" = "$(site_folder)" ] || fail 'sigouin-net/portage changed during a dry run. It must not.'
  [ -z "$(others_pending)" ] || printf 'NOTE: a --yes would stop now: sigouin-net/portage has other uncommitted changes.\n'
  [ -f "$SITE/index.html" ] || printf 'NOTE: a --yes would stop now: there is no game in %s yet.\n' "$SITE"
  printf 'DRY RUN: stopped here. Nothing was written in %s and nothing was uploaded. The build is in %s\n' "$SITE" "$DIST"
  exit 0
fi

[ -z "$(others_pending)" ] || fail 'sigouin-net/portage has other uncommitted changes.'
game_before="$(curl -s -m 20 "${GAME_LIVE}?fresh=$(date +%s)" | shasum -a 256 | cut -d' ' -f1)" || fail 'The live game page did not answer.'
rsync -a --delete "$DIST/" "$SITE/viewer/"
CONFIRM_DEPLOY=1 bash "$SITE_REPO/portage/deploy.sh" >> "$LOG" 2>&1 || fail 'The upload to Cloudflare failed.'
printf '4/5 uploaded (%s)\n' "$(grep -E '^Deployment URL:' "$LOG" | tail -n 1)"

# The deploy is done when the live page is the built page. Pages can take a few minutes.
want="$(shasum -a 256 < "$DIST/index.html" | cut -d' ' -f1)"
got=''
for attempt in $(seq 1 30); do
  got="$(curl -sL -m 20 "${LIVE}?fresh=$(date +%s)" | shasum -a 256 | cut -d' ' -f1)" || true
  [ "$got" = "$want" ] && break
  sleep 10
done
[ "$got" = "$want" ] || fail "The live page never matched the build (want ${want:0:16}, got ${got:0:16})."

while IFS= read -r file; do
  relative="${file#"$DIST"/}"
  [ "$relative" = index.html ] && continue
  local_hash="$(shasum -a 256 < "$file" | cut -d' ' -f1)"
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
printf '5/5 live files match the build: page %s, %s files. The live game page is unchanged (%s).\n' "${want:0:16}" "$(find "$DIST" -type f | wc -l | tr -d ' ')" "${game_after:0:16}"

node "$ROOT/deploy/smoke-assets.mjs" live "$LIVE" >> "$LOG" 2>&1 || fail 'The live viewer failed its smoke test.'
printf '     and the live viewer draws (%s)\n' "$(grep -E '^live assets:' "$LOG" | tail -n 1)"
printf 'LIVE: %s\n' "$LIVE"
printf 'Now commit sigouin-net: git -C %s add portage/site/viewer, then commit.\n' "$SITE_REPO"
