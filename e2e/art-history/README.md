# Portage art history

Capture a baseline before editing the art. Each pass adds a saved game render, a short caption and a camera for the timeline. Other matched angles stay in the scene menu. The archive lives under `scratch/` outside the game and release folders.

The commands run from the repository root on the development Mac. They use the existing game and e2e dependencies, Playwright Chromium and WebKit, and the `cwebp` encoder on PATH. The renderer runs the beta game locally, with sound muted. No external model library is involved.

## Start a study

Choose a fresh directory and capture the fixed views.

```sh
archive=scratch/new-study
views='^(trail|gate|hikedad)$'
node e2e/art-history/capture.mjs "$archive" woodsBase "$views"
```

After the first visible revision, capture the same cameras and start the book. Choose a changed camera as the last argument.

```sh
node e2e/art-history/capture.mjs "$archive" woods1 "$views"
node e2e/art-history/build.cjs "$archive/woods.passes.json" --start woodsBase woods1 Bark "Bark curls around the roots." trail
```

For each later revision, give the next capture a fresh tag and append it. Use consistent numbered tags so a retake of a different angle cannot reorder a series. A changed viewpoint needs a separate study.

```sh
node e2e/art-history/capture.mjs "$archive" woods2 "$views"
node e2e/art-history/build.cjs "$archive/woods.passes.json" woods2 Shade "Broken sunlight reaches the clearing." trail
node e2e/art-history/verify.cjs "$archive/woods"
```

Keep the JPEGs and the capture and pass manifests together. The `mobile/` cache can be regenerated. Check the current and previous images in the wipe, make sure both show the intended asset and use a fresh reviewer for each score. A distinct file hash alone cannot tell whether a visual change is good.

## Combine studies

Supply the book names in one archive directory. Use a single output for Caddie. Register a named subject in `combine.cjs` to give a new family of tags its own menu entry. Each pass compares to the preceding saved state of its own camera.

```sh
node e2e/art-history/combine.cjs "$archive/passes.passes.json" woods
node e2e/art-history/verify.cjs "$archive/passes"
```

The viewer opens on the latest ten images. Tap the counter for older groups, use the scene menu for a single subject and select the corner icon to enlarge the wipe. Drag the divider or use the arrows to step through images. In the enlarged view, tap Detail to magnify both renders 2.5× around the largest changes. The viewer estimates that spot from a small copy of the two images. Tap Detail again to return to the full scene.

Open the local HTML in a Caddie or CNVS browser node according to the workspace instructions. A study must fit within 20 MiB for local viewing. Start another study when needed and include both books in the combined command.

## One Caddie report

Use one archive directory with the subject books, the map atlas and the combined
`passes.passes.json`. Keep the individual books as inputs. Open only
`report.html` in the Portage Art Report node on page 4. The local refresh
script rebuilds and verifies that page before refreshing the node.

```sh
archive=scratch/ink-review
node e2e/art-history/report.cjs "$archive"
node e2e/art-history/verify-report.cjs "$archive"
```

Record new pass ranges in `rounds.cjs` when adding a round. Use the round that
produced a change even if an image was captured again later. Rounds 1–8 were
reconstructed from the early study batches. The subject names in `report.cjs`
group related studies across books.

The Mac reads full-size JPEGs beside the HTML. The phone uses embedded pairs
for every pass and the start and finish of each map view. Reports retain the
source books’ notes and checks. A pass review refers only to the version
reviewed. The builder rejects missing cameras, unassigned rounds and output
at or above Caddie’s 20 MiB limit.

### Original and latest gallery

The opening gallery uses `item-pairs.json` in the archive. For each name in
the Items index, capture the original build and the finished snapshot using
the same view. Keep the source JPEGs beside the report. Scene views follow
the same camera preset or trail position, and model studies use the same
pose and framing rules. Update the manifest's `round` and its `pairs` mapping
when a new round finishes. Each named item has an `id` and two `frames` in
original-to-latest order, each with the usual tag, hash, width and quality.
These whole-build comparisons are separate from the individual pass count.

The report checks the build number and refuses missing or identical pairs.
The WebKit check decodes both sides of each slider, tests dragging, checks
the embedded previews against the archived files, and exercises the round
picker. The Mac uses the original JPEGs. The phone uses smaller WebP images
to keep all comparisons available in one file.
