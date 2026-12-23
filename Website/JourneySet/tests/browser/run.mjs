// npm run test:browser                  everything, one part after the other
// npm run test:browser -- regressions   one part: regressions, features or looks
// npm run test:browser -- goals         only the checks with "goals" in their name
//
// Run one at a time. Three browsers at once take just as long, and some checks then fail for lack of speed.
import { runChecks, start, stop } from './harness.mjs';

const only = process.argv[2];
const wants = part => !only || only === part;
const isPart = ['regressions', 'features', 'looks'].includes(only);

if (wants('regressions') || !isPart) await import('./regressions.mjs');
if (wants('features') || !isPart) await import('./features.mjs');

await start();
let failed = 0;
if (only !== 'looks') failed += await runChecks(isPart ? '' : only);
if (wants('looks')) failed += await (await import('./looks.mjs')).checkLooks();
await stop();
process.exit(failed ? 1 : 0);
