// Started by tests/browser-tests.sh, which serves the site.
import "./behavior.mjs";
import { runChecks, start, stop } from "./harness.mjs";
import { checkLooks } from "./looks.mjs";

const [only, part = ""] = process.argv.slice(2);
await start();
let failed = 0;
if (only !== "looks") failed += await runChecks(only === "behavior" ? "" : only);
if (!only || only === "looks") failed += await checkLooks(part);
await stop();
process.exit(failed ? 1 : 0);
