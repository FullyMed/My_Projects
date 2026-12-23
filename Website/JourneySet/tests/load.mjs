// Lets `node --test` import the app's TypeScript the way Vite does, without a test framework.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));

/** load('src/utils/weekKey.ts') returns that file's exports. */
export const load = async path => (await runnerImport(root + path, { root, configFile: false, logLevel: 'error' })).module;
