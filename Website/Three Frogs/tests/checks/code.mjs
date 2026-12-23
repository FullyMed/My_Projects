// Checks on the files themselves: JavaScript syntax, the game list, that every
// link and picture exists, and that rules kept in more than one file agree.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(import.meta.dirname, "../..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const pages = fs.readdirSync(root).filter(f => f.endsWith(".html"));
let passed = 0;
let failed = 0;
function check(name, problems) {
  if (problems.length === 0) { passed++; if (process.env.VERBOSE) console.log("PASS ", name); return; }
  failed++;
  console.log("FAIL ", name);
  problems.slice(0, 10).forEach(p => console.log("     ", p));
}
// Linux (production) cares about capital letters in file names; Windows doesn't.
function existsExactly(file) {
  let dir = root;
  for (const part of path.normalize(file).split(path.sep)) {
    if (!fs.existsSync(dir) || !fs.readdirSync(dir).includes(part)) return false;
    dir = path.join(dir, part);
  }
  return true;
}

const scripts = fs.readdirSync(path.join(root, "Assets/JS")).filter(f => f.endsWith(".js"));
check("JavaScript syntax", scripts.flatMap(f => {
  const input = read(`Assets/JS/${f}`);
  try {
    execFileSync(process.execPath, [`--input-type=${f === "Hero3D.js" ? "module" : "commonjs"}`, "--check"], { input, stdio: "pipe" });
    return [];
  } catch (err) { return [`${f}: ${String(err.stderr).split("\n").slice(0, 5).join(" ")}`]; }
}));

// ── The games ──
const context = vm.createContext({});
vm.runInContext(`${read("Assets/JS/Games.js")}
  Object.assign(globalThis, { games: BOARDGAMES, times: GAME_TIMES, fitsPlayers: gameFitsPlayers, minutes: gameMinutes });`, context);
const { games, times, fitsPlayers, minutes } = context;
const names = games.map(g => g.name.toLowerCase());
check("no game is listed twice", names.filter((n, i) => names.indexOf(n) !== i));
check("every game has all its fields", games.filter(g =>
  !["name", "image", "players", "duration", "category", "description"].every(k => typeof g[k] === "string" && g[k].trim()) || !Array.isArray(g.tags)).map(g => g.name));
check("every game's picture exists", games.filter(g => !existsExactly(g.image)).map(g => `${g.name}: ${g.image}`));
check("every game fits a number of players", games.filter(g => ![1, 2, 3, 4, 5, 6, 7, 8].some(n => fitsPlayers(g, n))).map(g => `${g.name}: ${g.players}`));
check("every game fits a time group", games.filter(g => !Object.values(times).some(t => t.fits(minutes(g)))).map(g => `${g.name}: ${g.duration}`));
const options = new Set([...read("Collection.html").match(/id="categoryFilter"[\s\S]*?<\/select>/)[0].matchAll(/value="([^"]+)"/g)].map(m => m[1]));
check("every category can be picked", games.filter(g => !options.has(g.category)).map(g => `${g.name}: ${g.category}`));
check("every picked category has games", [...options].filter(o => !games.some(g => g.category === o)));
check("every page says the right number of games", pages.flatMap(p =>
  [...read(p).matchAll(/data-game-count>(\d+)</g)].filter(m => Number(m[1]) !== games.length).map(m => `${p}: ${m[1]}, not ${games.length}`)));

// ── Links and pictures in the pages, the scripts and the stylesheets ──
const local = (from, url) => {
  if (/^(https?:|mailto:|data:|#|\/$)/.test(url) || url === "") return [];
  const file = decodeURIComponent(url.split(/[?#]/)[0]);
  if (file === "") return [];
  return existsExactly(file.replace(/^\//, "")) ? [] : [`${from}: ${url}`];
};
check("every link and picture in a page exists", pages.flatMap(p =>
  [...read(p).matchAll(/\s(?:href|src)="([^"]*)"/g)].flatMap(m => local(p, m[1]))));
check("every #link in a page has a target", pages.flatMap(p => {
  const html = read(p);
  return [...html.matchAll(/href="#([^"]+)"/g)].filter(m => !m[1].startsWith("letter-") && !html.includes(`id="${m[1]}"`)).map(m => `${p}: #${m[1]}`);
}));
check("every page and endpoint a script names exists", scripts.flatMap(f =>
  [...read(`Assets/JS/${f}`).matchAll(/["'`]((?:Assets\/(?:PHP|Images)\/)?[A-Za-z][\w./-]*\.(?:html|php|jpg|png|webp))/g)].flatMap(m => local(f, m[1]))));
check("no id is used twice in a page", pages.flatMap(p => {
  const ids = [...read(p).matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  return ids.filter((id, i) => ids.indexOf(id) !== i).map(id => `${p}: ${id}`);
}));

// ── Things written down in more than one place ──
const rules = Object.fromEntries([...read("Assets/PHP/booking_rules.php").matchAll(/const (\w+)\s*=\s*"?([\d:]+)"?;/g)].map(m => [m[1], m[2]]));
const booking = read("Assets/JS/Booking.js");
check("Booking.js has the server's booking rules", ["OPEN_TIME", "CLOSE_TIME", "MAX_PEOPLE", "MAX_DAYS_AHEAD"].filter(name =>
  booking.match(new RegExp(`const ${name}\\s*=\\s*"?([\\d:]+)"?`))?.[1] !== rules[name]));
const flat = html => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const terms = flat(read("Terms-of-Use.html"));
check("the Terms say the same booking rules", [
  [rules.OPEN_TIME, "opening time"], [rules.CLOSE_TIME, "closing time"], [`${rules.MAX_PEOPLE} people`, "people"], [`${rules.MAX_DAYS_AHEAD} days`, "days ahead"],
].filter(([text]) => !terms.includes(text)).map(([text, what]) => `${what}: "${text}" isn't in the Terms`));
const dashes = pages.filter(p => flat(read(p).replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>/g, "")).includes("—"));
check("no em dashes on the pages", dashes);
const site = "https://threefrogsboardgame.com/";
const sitemap = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
check("the sitemap lists every page search engines may show", pages.flatMap(p => {
  const url = p === "index.html" ? site : site + p;
  const hidden = /<meta name="robots" content="[^"]*noindex/.test(read(p));
  if (hidden && sitemap.includes(url)) return [`${p} is noindex but in the sitemap`];
  if (!hidden && !sitemap.includes(url)) return [`${p} isn't in the sitemap and isn't noindex`];
  if (!hidden && !read(p).includes(`<link rel="canonical" href="${url}"`)) return [`${p} has no canonical link`];
  return [];
}));

console.log(`code: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
