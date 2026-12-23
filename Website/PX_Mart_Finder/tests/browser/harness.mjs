// Builds the site into a temporary folder and opens it in Chrome, served the way Netlify does.
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { root } from "../load.mjs";

const PUBLIC = path.join(root, "client/public");
/** A folder of its own for every run, so several can run at the same time. */
let OUT = "";

export const phone = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };
export const desk = { viewport: { width: 1280, height: 800 } };
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Waits until `fn` is true, up to 8 seconds. Better than a fixed wait, which fails on a busy computer. */
export const until = async (fn) => {
  for (const end = Date.now() + 8000; Date.now() < end; await sleep(50)) if (await fn()) return true;
  return false;
};

/** Filled in by start(). */
export const site = { url: "", browser: null };

export const loadChromium = async () => {
  try {
    // PLAYWRIGHT_CORE can point at a copy installed somewhere else
    const folder = process.env.PLAYWRIGHT_CORE;
    const { chromium } = await import(folder ? pathToFileURL(path.join(folder, "index.mjs")) : "playwright-core");
    return chromium;
  } catch {
    console.error("These checks need playwright-core and Google Chrome. Install it without changing package.json:");
    console.error("  npm install --no-save playwright-core");
    process.exit(1);
  }
};

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/** The real rules: [[headers]] in netlify.toml and the lines of _redirects. */
const readRules = () => {
  const headers = fs
    .readFileSync(path.join(root, "netlify.toml"), "utf8")
    .split("[[headers]]")
    .slice(1)
    .map((block) => ({
      for: block.match(/for = "(.*)"/)[1],
      values: [...block.matchAll(/^\s+([A-Za-z-]+) = "(.*)"$/gm)].map((m) => [m[1], m[2]]),
    }));
  const redirects = fs
    .readFileSync(path.join(PUBLIC, "_redirects"), "utf8")
    .split(/\r?\n/)
    .filter((line) => line.startsWith("/"))
    .map((line) => line.split(/\s+/));
  return { headers, redirects };
};
const matches = (rule, name) => name.startsWith(rule.replace("*", ""));

const serve = () => {
  const { headers, redirects } = readRules();
  const zipped = new Map();
  const server = http.createServer((request, response) => {
    let name = "/";
    try {
      name = decodeURIComponent(request.url.split("?")[0]);
    } catch {
      // A broken % code in the address is just an unknown page
    }
    let status = 200;
    let file = [OUT, PUBLIC].map((folder) => path.join(folder, name)).find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
    if (!file) {
      const [, target, code] = redirects.find(([rule]) => matches(rule, name));
      file = path.join(OUT, target);
      status = Number(code);
    }
    for (const rule of headers.filter((h) => matches(h.for, name)))
      for (const [key, value] of rule.values)
        // This one would turn http://localhost into https
        if (key !== "Strict-Transport-Security") response.setHeader(key, value);
    response.setHeader("content-type", TYPES[path.extname(file)] ?? "application/octet-stream");
    if (/\.(html|js|css|json)$/.test(file)) {
      if (!zipped.has(file)) zipped.set(file, zlib.gzipSync(fs.readFileSync(file)));
      response.setHeader("content-encoding", "gzip");
      return response.writeHead(status).end(zipped.get(file));
    }
    response.writeHead(status);
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done(`http://localhost:${server.address().port}`)));
};

export const start = async () => {
  const chromium = await loadChromium();
  OUT = fs.mkdtempSync(path.join(os.tmpdir(), "px-mart-tests-"));
  const { build } = await import("vite");
  // The 130 MB of photos are served from client/public instead of being copied for every run
  await build({
    configFile: path.join(root, "vite.config.ts"),
    logLevel: "error",
    build: { outDir: OUT, emptyOutDir: true, copyPublicDir: false },
  });
  site.url = await serve();
  site.browser = await chromium.launch({ channel: "chrome" });
};

export const stop = async () => {
  await site.browser.close();
  fs.rmSync(OUT, { recursive: true, force: true });
};

/** The windows each job opened, so they can be closed when it ends. */
const windows = new AsyncLocalStorage();

/** Opens a page in a new visitor's browser. `stored` fills localStorage. */
export const open = async (url, { ctx = desk, stored = {}, routes } = {}) => {
  const context = await site.browser.newContext(ctx);
  windows.getStore()?.push(context);
  // The few photos that load from Unsplash, so the checks work offline
  await context.route("https://images.unsplash.com/**", (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
  await routes?.(context);
  await context.addInitScript((entries) => {
    for (const [key, value] of entries) if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }, Object.entries(stored));
  const page = await context.newPage();
  page.errors = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && page.errors.push(m.text().slice(0, 200)));
  page.on("pageerror", (e) => page.errors.push(String(e).slice(0, 200)));
  await page.goto(site.url + url);
  return page;
};

/** Runs the jobs a few at a time. More than that and Chrome gets too slow for the results to mean anything. */
export const runJobs = async (jobs, atOnce = 5) => {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const opened = [];
      await windows.run(opened, job);
      await Promise.all(opened.map((window) => window.close()));
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
};

const checks = [];
/** check("what should happen", async () => { ... throws if it doesn't }) */
export const check = (name, fn) => checks.push([name, fn]);

/** Returns how many checks failed. */
export const runChecks = async (only = "") => {
  const chosen = checks.filter(([name]) => name.toLowerCase().includes(only.toLowerCase()));
  let failed = 0;
  await runJobs(
    chosen.map(([name, fn]) => async () => {
      try {
        await fn();
        console.log("ok  ", name);
      } catch (error) {
        failed++;
        console.log("FAIL", name, "\n     ", String(error.message ?? error).slice(0, 500));
      }
    })
  );
  console.log(chosen.length - failed, "of", chosen.length, "checks pass");
  return failed;
};
