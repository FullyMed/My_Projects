// Lets `node --test` import the app's TypeScript the way Vite does, without a test framework.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

export const root = fileURLToPath(new URL("..", import.meta.url));

/** load("client/src/lib/search.ts") returns that file's exports. */
export const load = async (path) =>
  (await runnerImport(root + path, { root, configFile: false, logLevel: "error" })).module;

export const readJson = (path) => JSON.parse(readFileSync(root + path, "utf8"));
