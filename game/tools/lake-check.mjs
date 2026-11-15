// Runs the checks of tests/lakes-support.ts on the layouts and prints what is wrong, without vitest:
//   node game/tools/lake-check.mjs [a|b|c ...]
// A fast loop while a shape is being drawn. The suite (tests/lakes.test.ts) is still the proof.
import { LAKE_LAYOUTS } from '../src/data/lakes.ts';
import * as checks from '../tests/lakes-support.ts';

const wanted = process.argv.slice(2);
let bad = 0;
for (const layout of LAKE_LAYOUTS) {
  if (wanted.length > 0 && !wanted.includes(layout.id)) continue;
  const problems = [checks.checkMainLine, checks.checkWidth, checks.checkSideLakes, checks.checkPortages, checks.checkSides, checks.checkCounts, checks.checkPlaces, checks.checkBox, checks.checkPaddle].flatMap((check) => check(layout));
  const metres = checks.routeMetres(layout);
  console.log(`${layout.id}: paddle ${(metres / 1000).toFixed(2)} km, ${(metres / 3.2 / 60).toFixed(1)} min; narrowest ${checks.widthOfMainLine(layout).toFixed(0)} m; ${layout.places.length} places, ${layout.islands.length} islands; ${problems.length} problems`);
  for (const problem of problems) console.log(`  ${problem}`);
  bad += problems.length;
}
process.exit(bad === 0 ? 0 : 1);
