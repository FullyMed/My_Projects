// npm run test:browser                  everything, one part after the other
// npm run test:browser -- behavior      one part: behavior or looks
// npm run test:browser -- brand         only the checks with "brand" in their name
import "./behavior.mjs";
import { runChecks, start, stop } from "./harness.mjs";
import { checkLooks } from "./looks.mjs";

const only = process.argv[2];

await start();
let failed = 0;
if (only !== "looks") failed += await runChecks(only === "behavior" ? "" : only);
if (!only || only === "looks") failed += await checkLooks();
await stop();
process.exit(failed ? 1 : 0);
