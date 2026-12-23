// How every page looks, in every state, from a small phone to a wide screen:
// nothing sticks out sideways, no console errors, no accessibility problems
// (axe, WCAG AA), and buttons big enough for a finger. Pictures of all of it go
// to tests/.tmp/looks, to look through after a design change.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { addBooking, axeSource, day, logIn, makeAccount, newVisitor, open, phone, runJobs, sleep } from "./harness.mjs";

const SHOTS = path.join(import.meta.dirname, "../.tmp/looks");
const WIDTHS = [320, 375, 768, 1024, 1440, 1920];
const AXE_WIDTHS = [375, 1440];

const fillHours = async page => {
  await page.fill("#date", day(2));
  await page.dispatchEvent("#date", "change");
  await page.locator('.hour:not([disabled])').nth(2).click();
};
// name, page, who (nobody | member | newcomer | staff), what to wait for, and what to do first
const VIEWS = [
  ["home", "index.html", "nobody", "#pickerTable .dealt"],
  ["home-member", "index.html", "member", "#pickerTable .dealt"],
  ["about", "About.html", "nobody"],
  ["terms", "Terms-of-Use.html", "nobody"],
  ["privacy", "Privacy-Policy.html", "nobody"],
  ["missing", "no-such-page", "nobody"],
  ["login", "Login.html", "nobody"],
  ["login-error", "Login.html", "nobody", null, async page => { await page.click("#loginForm [type=submit]"); await page.waitForSelector("#loginResult .form-error"); }],
  ["signup", "Signup.html", "nobody"],
  ["forgot", "Forgot-password.html", "nobody"],
  ["reset", "Forgot-password.html?token=x", "nobody"],
  ["verify-bad-link", "Verify-email.html?token=x", "nobody", "#verifyResult .form-error"],
  ["booking-login", "Booking.html", "nobody", "#authPopup:not(.hidden)"],
  ["booking", "Booking.html?people=4", "member", "#bookingForm", fillHours],
  ["booking-done", "Booking.html?people=4", "fresh", "#bookingForm", async page => { await fillHours(page); await page.click("#bookingForm [type=submit]"); await page.waitForSelector("#bookingResult h2"); }],
  ["booking-newcomer", "Booking.html", "newcomer", "#verifyNotice:not(.hidden)"],
  ["collection", "Collection.html", "member", ".game-card"],
  ["collection-none", "Collection.html?q=zzzz", "member", ".empty-note"],
  ["dashboard", "Dashboard.html", "member", ".booking-card"],
  ["dashboard-forms", "Dashboard.html", "member", ".booking-card", async page => { await page.click("#editAvatarBtn"); for (const s of await page.locator(".account-edit summary").all()) await s.click(); }],
  ["dashboard-cancel", "Dashboard.html", "member", ".cancelBtn", page => page.locator(".cancelBtn").first().click()],
  ["dashboard-newcomer", "Dashboard.html", "newcomer", "#verifyNotice:not(.hidden)"],
  ["staff", "Staff.html", "staff", ".staff-hour"],
  ["staff-denied", "Staff.html", "member", "#staffDenied:not(.hidden)"],
  ["menu", "About.html", "member", null, page => page.click("#navToggle"), [320, 375, 768]],
];

const whatSticksOut = () => {
  const wide = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth <= wide) {
    // html clips sideways overflow, so also look for text cut off at the edge
    const cut = [...document.querySelectorAll("main *, header *, footer *")].filter(el => {
      if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
      const box = el.getBoundingClientRect();
      if (!box.width || getComputedStyle(el).visibility === "hidden") return false;
      if (el.closest(".visually-hidden, .avatar-scroll-wrapper, .shelf-row, .picker-table, .footer-name, .split-name, [aria-hidden=true]")) return false;
      return box.right > wide + 1 || box.left < -1;
    });
    return cut.map(el => `${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 30)}"`);
  }
  return [`the page is ${document.documentElement.scrollWidth}px wide`];
};
const whatSpillsOut = () => [...document.querySelectorAll("button, .btn, .hour span, .booking-card *, .badge")]
  .filter(el => el.textContent.trim() && el.offsetWidth && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline" && getComputedStyle(el).overflow === "visible")
  .map(el => `${el.id || el.className || el.tagName} "${el.textContent.trim().slice(0, 30)}"`);
const whatIsTooSmall = () => [...document.querySelectorAll("button, input:not([type=radio]), select, summary, .btn, .nav-links a, .footer-links a")]
  .filter(el => {
    const box = el.getBoundingClientRect();
    if (!box.width || getComputedStyle(el).visibility === "hidden" || el.matches(".edit-avatar")) return false; // the pencil's tap area is larger than it looks
    return box.height < 43.5 || box.width < 43.5;
  }).map(el => { const b = el.getBoundingClientRect(); return `${el.id || el.className || el.textContent.trim()} ${Math.round(b.width)}x${Math.round(b.height)}`; });

/** only: part of a view's name, to look at just those. */
export async function checkLooks(only = "") {
  if (!only) fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  const member = makeAccount({ name: "Siti Nur'aini Kusumawardhani" });
  addBooking(member.email, { date: day(0), start: "00:00", end: "23:59" });
  addBooking(member.email, { date: day(3), start: "13:00", end: "15:00", people: 1 });
  addBooking(member.email, { date: day(4), start: "13:00", end: "15:00", status: "cancelled_by_cafe" });
  addBooking(member.email, { date: day(-3), start: "13:00", end: "15:00" });
  for (let i = 0; i < 4; i++) addBooking(makeAccount().email, { date: day(2), start: "19:00", end: "20:30" });
  const accounts = { member, newcomer: makeAccount({ verified: false }), staff: makeAccount({ name: "Staff Frog", staff: true }) };

  const problems = [];
  let looked = 0;
  // One browser window per page and state, resized from narrow to wide
  await runJobs(VIEWS.filter(([name]) => name.includes(only)).map(([name, url, who, ready, act, widths = WIDTHS]) => async () => {
    const say = text => problems.push(`${name}: ${text}`);
    for (const kind of [phone, null]) {
      const mine = widths.filter(w => (w < 769) === Boolean(kind));
      if (!mine.length) continue;
      try {
        const context = await newVisitor({ ...(kind ?? {}), viewport: { width: mine[0], height: kind ? 780 : 900 }, reducedMotion: "reduce" });
        const account = who === "fresh" ? makeAccount() : accounts[who];
        const page = await open(url, { context, as: account });
        if (ready) await page.waitForSelector(ready, { timeout: 9000 });
        await page.waitForSelector(".nav-loading", { state: "detached" });
        await act?.(page);
        await page.evaluate(() => document.fonts.ready);
        for (const width of mine) {
          await page.setViewportSize({ width, height: kind ? 780 : 900 });
          await sleep(150);
          looked++;
          for (const thing of await page.evaluate(whatSticksOut)) say(`${width}px: sticks out: ${thing}`);
          for (const thing of await page.evaluate(whatSpillsOut)) say(`${width}px: text wider than its box: ${thing}`);
          if (kind) for (const thing of await page.evaluate(whatIsTooSmall)) say(`${width}px: small to tap: ${thing}`);
          if (AXE_WIDTHS.includes(width)) {
            await page.evaluate(axeSource);
            const { violations } = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }));
            for (const v of violations) say(`${width}px: ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.any[0]?.message ?? ""}`).join(" | ")}`);
          }
          const dialog = await page.locator("[role=dialog]:not(.hidden)").count();
          await page.screenshot({ path: path.join(SHOTS, `${name}-${width}.png`), fullPage: !dialog && !["collection", "home", "home-member"].includes(name) });
        }
        const expected = name === "missing" ? /404/ : name === "verify-bad-link" ? /400/ : name === "staff-denied" ? /403/ : null;
        for (const error of page.errors) if (!expected?.test(error)) say(`console: ${error}`);
      } catch (error) {
        say(String(error.message).split("\n")[0]);
      }
    }
  }), Math.min(10, Math.max(3, os.cpus().length - 4)));

  for (const problem of [...new Set(problems)].sort()) console.log("FAIL ", problem);
  console.log(`looks: ${looked} screens, ${new Set(problems).size} problems (pictures in tests/.tmp/looks)`);
  return problems.length;
}
