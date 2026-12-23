// Opens the site that tests/browser-tests.sh serves in Chrome, with test accounts
// of its own for every check, so the checks can run at the same time.
import { AsyncLocalStorage } from "node:async_hooks";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";

const packages = createRequire(path.join(import.meta.dirname, "../.tmp/package.json"));
const { chromium } = packages("playwright-core");
export const axeSource = packages("axe-core").source;

export const SITE = process.env.SITE;
export const phone = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };
export const desk = { viewport: { width: 1280, height: 800 } };
export const sleep = ms => new Promise(done => setTimeout(done, ms));

let browser;
export const start = async () => {
  browser = await chromium.launch({
    channel: "chrome",
    ignoreDefaultArgs: ["--disable-back-forward-cache"], // Back has to behave like it does for visitors
    args: ["--enable-unsafe-swiftshader"], // WebGL without a graphics card
  });
};
export const stop = () => browser.close();

// ── Database ──
const [mysql, ...mysqlArgs] = process.env.MYSQL.split(" ");
export function sql(query) {
  // Through cygpath's folder names on Windows: /c/xampp -> C:/xampp
  const program = mysql.replace(/^\/([a-z])\//, "$1:/");
  return execFileSync(program, [...mysqlArgs, process.env.DB_NAME, "-N", "-e", `SET time_zone = '+07:00'; ${query}`], { encoding: "utf8" }).trim();
}

export const PASSWORD = "password123";
let hash = "";
let count = 0;
/** Makes an account. Options: name, verified (true), staff (false). */
export function makeAccount({ name = "Test Frog", verified = true, staff = false } = {}) {
  hash ||= execFileSync("php", ["-r", `echo password_hash('${PASSWORD}', PASSWORD_BCRYPT, ['cost' => 4]);`], { encoding: "utf8" });
  const email = `frog${process.pid}-${++count}@example.com`;
  sql(`INSERT INTO users (name, email, password, email_verified_at, is_staff) VALUES ('${name.replaceAll("'", "''")}', '${email}', '${hash}', ${verified ? "NOW()" : "NULL"}, ${staff ? 1 : 0})`);
  return { name, email };
}
/** A day in café time: day(1) is tomorrow. */
export const day = offset => new Date(Date.now() + 7 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10);
export function addBooking(email, { date = day(1), start = "14:00", end = "16:00", people = 2, name = "Test Frog", status = "active" } = {}) {
  sql(`INSERT INTO bookings (name, email, date, start_time, end_time, people, status) VALUES ('${name}', '${email}', '${date}', '${start}', '${end}', ${people}, '${status}')`);
}

// ── Browser ──
const windows = new AsyncLocalStorage();
export async function newVisitor(options = desk) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(12000);
  windows.getStore()?.push(context);
  return context;
}
/** Logs a visitor in without using the page. */
export async function logIn(context, account, password = PASSWORD) {
  const { csrfToken } = await (await context.request.post(`${SITE}/Assets/PHP/check_session.php`)).json();
  const answer = await context.request.post(`${SITE}/Assets/PHP/login.php`, { form: { email: account.email, password, csrf_token: csrfToken } });
  if (!answer.ok()) throw new Error(`login failed: ${await answer.text()}`);
}
/** Opens a page. Options: context, as (an account to log in), ctx (browser options), before(context). */
export async function open(url, { context, as, ctx, before } = {}) {
  context ??= await newVisitor(ctx);
  if (as) await logIn(context, as);
  const page = await context.newPage();
  page.errors = [];
  page.on("console", m => ["error", "warning"].includes(m.type()) && page.errors.push(m.text().slice(0, 300)));
  page.on("pageerror", e => page.errors.push(String(e).slice(0, 300)));
  await before?.(context, page);
  await page.goto(`${SITE}/${url}`);
  return page;
}
/** Makes one endpoint slow. */
export const slow = (target, endpoint, ms) => target.route(`**/Assets/PHP/${endpoint}*`, async route => {
  await sleep(ms);
  await route.continue().catch(() => {}); // the page may have moved on
});

// ── Checks ──
export async function runJobs(jobs, atOnce) {
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const opened = [];
      await windows.run(opened, job);
      await Promise.all(opened.map(w => w.close()));
    }
  }));
}
const checks = [];
/** check("what should happen", async () => { ... throws if it doesn't }) */
export const check = (name, fn) => checks.push([name, fn]);
export async function runChecks(only = "") {
  const chosen = checks.filter(([name]) => name.toLowerCase().includes(only.toLowerCase()));
  let failed = 0;
  await runJobs(chosen.map(([name, fn]) => async () => {
    try {
      await fn();
      if (process.env.VERBOSE) console.log("PASS ", name);
    } catch (error) {
      failed++;
      console.log("FAIL ", name, "\n     ", String(error.message ?? error).slice(0, 500));
    }
  }), 6);
  console.log(`browser: ${chosen.length - failed} passed, ${failed} failed`);
  return failed;
}
