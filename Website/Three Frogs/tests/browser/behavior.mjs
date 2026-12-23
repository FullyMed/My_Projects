// What visitors do, and what should happen.
import assert from "node:assert/strict";
import fs from "node:fs";
import { PASSWORD, SITE, addBooking, check, day, desk, logIn, makeAccount, newVisitor, open, phone, slow, sleep, sql } from "./harness.mjs";

const url = page => page.url().replace(`${SITE}/`, "");
const focused = page => page.evaluate(() => {
  const el = document.activeElement;
  return el === document.body || !el ? "nothing" : el.id || el.className || el.tagName;
});

// ── Forms on a slow connection ──
check("signup sent before the session check is back still works", async () => {
  const page = await open("Signup.html", { before: context => slow(context, "check_session.php", 1500) });
  await page.fill("#signupName", "Slow Frog");
  await page.fill("#signupEmail", `slow${process.pid}@example.com`);
  await page.fill("#signupPassword", PASSWORD);
  await page.click("#signupForm button[type=submit]");
  await page.waitForSelector("#signupResult h2", { timeout: 9000 });
  assert.equal(url(page), "Signup.html");
});
check("reset request sent early keeps the email out of the address bar", async () => {
  const page = await open("Forgot-password.html", { before: context => slow(context, "check_session.php", 1500) });
  await page.fill("#resetEmail", "someone@example.com");
  await page.click("#requestForm button[type=submit]");
  await page.waitForSelector("#requestResult .form-success", { timeout: 9000 });
  assert.equal(url(page), "Forgot-password.html");
});
check("password buttons work before the session check is back", async () => {
  const page = await open("Signup.html", { before: context => slow(context, "check_session.php", 1500) });
  await page.click("#toggleSignupPassword", { timeout: 1000 });
  assert.equal(await page.getAttribute("#signupPassword", "type"), "text");
});
check("the page asks for the session once", async () => {
  for (const name of ["index", "Login", "Booking", "Collection"]) {
    let asked = 0;
    const page = await open(`${name}.html`, { before: (c, p) => p.on("request", r => r.url().includes("check_session") && asked++), as: name === "Collection" ? makeAccount() : null });
    await sleep(600);
    assert.equal(asked, 1, `${name}.html asked ${asked} times`);
    await page.close();
  }
});

// ── Coming back after logging in ──
const logInOnPage = async (page, account) => {
  await page.fill("#loginEmail", account.email);
  await page.fill("#loginPassword", PASSWORD);
  await page.click("#loginForm button[type=submit]");
};
check("booking for 5 from the home page survives logging in", async () => {
  const page = await open("Booking.html?people=5");
  await page.click("#authPopupLoginBtn");
  await page.waitForURL("**/Login.html*");
  await logInOnPage(page, makeAccount());
  await page.waitForURL("**/Booking.html*");
  await page.waitForSelector("#bookingForm", { state: "visible" });
  assert.equal(await page.inputValue("#people"), "5");
});
check("the picker's choice survives logging in", async () => {
  const page = await open("index.html");
  await page.check('input[name=players][value="6"]', { force: true });
  await page.check('input[name=time][value="long"]', { force: true });
  await page.click("#pickerCount a");
  await page.waitForURL("**/Login.html*");
  await logInOnPage(page, makeAccount());
  await page.waitForURL("**/Collection.html*");
  assert.equal(await page.inputValue("#playersFilter"), "6");
  assert.equal(await page.inputValue("#timeFilter"), "long");
});
check("login never goes to another site", async () => {
  const account = makeAccount();
  for (const next of ["https://example.com", "//example.com/a.html", "/\\example.com", "javascript:alert(1)", "Assets/PHP/logout.php", "Booking.html@example.com", "Booking.html?people=5&next=//example.com", "Nope..html"]) {
    const page = await open(`Login.html?next=${encodeURIComponent(next)}`, { as: account });
    await page.waitForURL(u => !u.href.includes("Login.html"));
    assert.ok(/^(index\.html|Booking\.html)/.test(url(page)), `${next} went to ${page.url()}`);
    await page.close();
  }
});

// ── Booking ──
const fillBooking = async (page, { date = day(2), start = "13:00", end = "15:00", people = "3" } = {}) => {
  await page.waitForSelector("#bookingForm", { state: "visible" });
  await page.fill("#date", date);
  await page.fill("#start-time", start);
  await page.fill("#end-time", end);
  await page.fill("#people", people);
  await page.click("#bookingForm button[type=submit]");
};
check("booking a table works and says when in plain words", async () => {
  const page = await open("Booking.html", { as: makeAccount() });
  await fillBooking(page);
  const text = await page.innerText("#bookingResult:has(h2)");
  assert.match(text, /You're booked/);
  assert.match(text, /(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/, `no readable date in: ${text}`);
  assert.deepEqual(page.errors, []);
});
check("booking still works after logging out and in again in another tab", async () => {
  const account = makeAccount();
  const page = await open("Booking.html", { as: account });
  await page.waitForSelector("#bookingForm", { state: "visible" });
  await page.context().request.post(`${SITE}/Assets/PHP/logout.php`);
  await logIn(page.context(), account);
  await fillBooking(page, { start: "17:00", end: "18:00" });
  await page.waitForSelector("#bookingResult h2", { timeout: 4000 });
});
check("booking isn't made for someone else who logged in in another tab", async () => {
  const [first, second] = [makeAccount({ name: "First Frog" }), makeAccount({ name: "Second Frog" })];
  const page = await open("Booking.html", { as: first });
  await page.waitForSelector("#bookingForm", { state: "visible" });
  await page.context().request.post(`${SITE}/Assets/PHP/logout.php`);
  await logIn(page.context(), second);
  await fillBooking(page, { start: "18:00", end: "19:00" });
  await page.waitForSelector("#bookingResult .form-error");
  assert.equal(sql(`SELECT COUNT(*) FROM bookings WHERE email = '${second.email}'`), "0");
});

// ── Dashboard and Staff ──
check("cancelling a booking keeps the keyboard's place", async () => {
  const account = makeAccount();
  addBooking(account.email, { start: "12:00", end: "12:30" });
  const page = await open("Dashboard.html", { as: account });
  await page.click(".cancelBtn");
  assert.equal(await focused(page), "closePopup", "the safe button should have the focus");
  await page.click("#confirmCancel");
  await page.waitForSelector("text=No upcoming bookings");
  assert.notEqual(await focused(page), "nothing");
});
check("Escape can't hide a cancellation that's already being sent", async () => {
  const account = makeAccount();
  addBooking(account.email, { start: "12:30", end: "13:00" });
  const page = await open("Dashboard.html", { as: account, before: c => slow(c, "cancel_booking.php", 800) });
  await page.click(".cancelBtn");
  await page.click("#confirmCancel");
  await page.keyboard.press("Escape");
  assert.ok(await page.isVisible("#cancelPopup"), "the dialog closed while the request was on its way");
  await page.waitForSelector("text=No upcoming bookings");
});
check("a Dashboard whose login ended goes to the login page", async () => {
  const page = await open("Dashboard.html", {
    as: makeAccount(),
    before: context => context.route("**/get_bookings.php", async route => {
      await context.request.post(`${SITE}/Assets/PHP/logout.php`);
      await route.continue();
    }),
  });
  await page.waitForURL("**/Login.html*", { timeout: 4000 });
});
check("staff can cancel a customer's booking from the keyboard", async () => {
  const customer = makeAccount();
  addBooking(customer.email, { date: day(0), start: "00:00", end: "23:59" });
  const page = await open("Staff.html", { as: makeAccount({ staff: true }) });
  const mine = page.locator(".booking-card", { hasText: customer.email });
  await mine.locator(".cancelBtn").focus();
  await page.keyboard.press("Enter");
  await page.fill("#staffCancelReason", "Private event");
  await page.focus("#staffConfirmCancel");
  await page.keyboard.press("Enter");
  await mine.locator("text=Cancelled by the café").waitFor();
  assert.notEqual(await focused(page), "nothing");
});

// ── Back and forward ──
for (const name of ["index.html", "About.html", "Collection.html"]) {
  check(`Back to ${name} after logging out shows you as logged out`, async () => {
    const page = await open(name, { as: makeAccount() });
    await page.waitForSelector(".logout-link", { state: "attached" });
    await page.goto(`${SITE}/Terms-of-Use.html`);
    await page.context().request.post(`${SITE}/Assets/PHP/logout.php`);
    await page.goBack({ waitUntil: "commit" });
    await page.waitForFunction(() => document.querySelector('#navLinks a[href="Login.html"]') || location.pathname.endsWith("Login.html"), null, { timeout: 4000 });
  });
}

// ── Collection ──
check("Collection filters survive a reload", async () => {
  const page = await open("Collection.html", { as: makeAccount() });
  await page.waitForSelector(".game-card");
  await page.fill("#searchInput", "ticket");
  await page.selectOption("#playersFilter", "4");
  const before = await page.innerText("#resultCount");
  await page.reload();
  await page.waitForSelector(".game-card");
  assert.equal(await page.innerText("#resultCount"), before);
  assert.equal(await page.inputValue("#searchInput"), "ticket");
});
check("every letter in the Collection rail jumps to its games", async () => {
  const page = await open("Collection.html", { as: makeAccount() });
  await page.waitForSelector(".game-card");
  const broken = await page.evaluate(() => [...document.querySelectorAll(".alphabet-nav a[href]")]
    .filter(a => !document.getElementById(decodeURIComponent(a.hash.slice(1)))).map(a => a.textContent));
  assert.deepEqual(broken, []);
});

// ── The 3D table ──
check("losing the graphics card brings the still picture back for good", async () => {
  const page = await open("index.html");
  await page.waitForSelector("#story.is-3d", { timeout: 20000 });
  await page.evaluate(() => {
    const canvas = document.querySelector(".story-canvas");
    window.frames3D = 0;
    const gl = canvas.getContext("webgl2");
    const draw = gl.drawElements.bind(gl);
    gl.drawElements = (...args) => { window.frames3D++; return draw(...args); };
    gl.getExtension("WEBGL_lose_context").loseContext();
  });
  await page.waitForSelector("#story:not(.is-3d)");
  await sleep(300);
  await page.evaluate(() => { window.frames3D = 0; });
  await page.mouse.wheel(0, 300);
  await sleep(500);
  await page.mouse.wheel(0, -300);
  await sleep(500);
  assert.equal(await page.evaluate(() => window.frames3D), 0, "it kept drawing to a lost canvas");
});

// ── Without JavaScript, and on phones ──
check("pages that need JavaScript say so when it's off", async () => {
  for (const name of ["Booking", "Dashboard", "Collection", "Staff", "Login", "Signup", "Forgot-password", "Verify-email"]) {
    const page = await open(`${name}.html`, { ctx: { ...desk, javaScriptEnabled: false } });
    assert.match(await page.locator("body").innerText(), /JavaScript/, `${name}.html says nothing`);
  }
});
check("the phone menu opens, closes with Escape and gives the focus back", async () => {
  const page = await open("About.html", { ctx: phone });
  await page.waitForSelector('#navLinks a[href="Login.html"]', { state: "attached" });
  await page.click("#navToggle");
  assert.ok(await page.isVisible('#navLinks a[href="Login.html"]'));
  await page.keyboard.press("Escape");
  await sleep(400);
  assert.ok(!(await page.isVisible('#navLinks a[href="Login.html"]')));
  assert.equal(await focused(page), "navToggle");
});
check("a verification email's link verifies the account", async () => {
  const context = await newVisitor();
  const account = makeAccount({ verified: false });
  const page = await open("Dashboard.html", { context, as: account });
  await page.click("#resendVerificationBtn");
  await page.waitForSelector("#resendVerificationResult .form-success");
  const mails = fs.readdirSync(process.env.MAIL_DIR).map(f => fs.readFileSync(`${process.env.MAIL_DIR}/${f}`, "utf8"));
  const mail = mails.find(m => m.includes(account.email));
  await page.goto(mail.match(/https?:\/\/\S+Verify-email\.html\?token=\w+/)[0].replace(/^https?:\/\/[^/]+/, SITE));
  await page.waitForSelector("text=Email verified!");
});

// ── Free tables per hour ──
const pickedHours = page => page.$$eval('.hour[aria-pressed="true"] .hour-time', els => els.map(el => el.textContent));
check("tapping hours fills the times in, and a later hour makes the visit longer", async () => {
  const page = await open("Booking.html", { as: makeAccount() });
  await page.fill("#date", day(6));
  await page.dispatchEvent("#date", "change");
  const tap = time => page.locator(".hour", { hasText: time }).click();
  await tap("14:00");
  assert.deepEqual([await page.inputValue("#start-time"), await page.inputValue("#end-time")], ["14:00", "15:00"]);
  await tap("16:00");
  assert.deepEqual([await page.inputValue("#start-time"), await page.inputValue("#end-time")], ["14:00", "17:00"]);
  assert.deepEqual(await pickedHours(page), ["14:00", "15:00", "16:00"]);
  await tap("12:00");
  assert.deepEqual(await pickedHours(page), ["12:00"]);
});
check("a full hour can't be picked, or stretched over", async () => {
  for (let i = 0; i < 4; i++) addBooking(makeAccount().email, { date: day(7), start: "15:00", end: "16:00" });
  const page = await open("Booking.html", { as: makeAccount() });
  await page.fill("#date", day(7));
  await page.dispatchEvent("#date", "change");
  const full = page.locator(".hour", { hasText: "15:00" });
  await full.waitFor();
  assert.equal(await full.isDisabled(), true);
  assert.match(await full.textContent(), /Full/);
  await page.locator(".hour", { hasText: "14:00" }).click();
  await page.locator(".hour", { hasText: "17:00" }).click();
  assert.deepEqual(await pickedHours(page), ["17:00"]);
});
check("booking works when the free tables can't be loaded", async () => {
  const page = await open("Booking.html", { as: makeAccount(), before: context => context.route("**/availability.php*", route => route.abort()) });
  await page.fill("#date", day(8));
  await page.fill("#start-time", "13:00");
  await page.fill("#end-time", "14:30");
  await page.fill("#people", "2");
  await page.click("#bookingForm [type=submit]");
  await page.waitForSelector("#bookingResult h2");
});

// ── Your own details ──
check("a new name shows up everywhere on the page and stays", async () => {
  const page = await open("Dashboard.html", { as: makeAccount({ name: "Old Frog" }) });
  await page.click("text=Change your name");
  await page.fill("#newName", "<b>Zoë</b>");
  await page.click("#changeNameForm [type=submit]");
  await page.waitForSelector("#nameUpdateMessage .form-error");
  await page.fill("#newName", "Zoë O'Frog");
  await page.click("#changeNameForm [type=submit]");
  await page.waitForSelector("#nameUpdateMessage .form-success");
  for (let i = 0; i < 2; i++) {
    assert.match(await page.textContent("#userInfo"), /Zoë O'Frog/);
    assert.match(await page.textContent(".nav-name"), /Zoë O'Frog/);
    if (!i) { await page.reload(); await page.waitForSelector("#userInfo :text('Zoë')"); }
  }
});
check("a new password keeps you logged in here and logs other devices out", async () => {
  const account = makeAccount();
  const here = await open("Dashboard.html", { as: account });
  const elsewhere = await open("Dashboard.html", { as: account });
  await here.click("text=Change your password");
  await here.fill("#currentPassword", "not-it-at-all");
  await here.fill("#newPassword", "brand-new-pass");
  await here.click("#changePasswordForm [type=submit]");
  await here.waitForSelector("#passwordUpdateMessage .form-error");
  await here.fill("#currentPassword", PASSWORD);
  await here.click("#changePasswordForm [type=submit]");
  await here.waitForSelector("#passwordUpdateMessage .form-success");
  assert.equal(await here.inputValue("#newPassword"), "", "the form is emptied");
  await here.reload();
  await here.waitForSelector("#upcomingBookings", { state: "visible" });
  await elsewhere.reload();
  await elsewhere.waitForURL("**/Login.html*");
  await logIn(await newVisitor(), account, "brand-new-pass");
});
check("picking an avatar with the arrow keys never scrolls the page sideways", async () => {
  const page = await open("Signup.html", { ctx: phone });
  await page.focus("#signupForm input[name=avatar]:checked");
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  assert.equal(await page.$eval("input[name=avatar]:checked", el => el.value), "Assets/Images/Avatars/Squid.jpg");
  assert.equal(await page.evaluate(() => scrollX), 0);
  assert.equal(await page.evaluate(() => {
    const box = document.querySelector("input[name=avatar]:checked + img").getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth;
  }), true, "the picked avatar is in view");
});

// ── Finding your way ──
check("a Collection search survives logging in", async () => {
  const page = await open("Collection.html?q=catan&players=4");
  await page.waitForURL("**/Login.html*");
  await logInOnPage(page, makeAccount());
  await page.waitForURL("**/Collection.html?*");
  await page.waitForSelector(".game-card");
  assert.equal(await page.inputValue("#searchInput"), "catan");
});
check("Skip to content is the first Tab stop and lands in the page", async () => {
  const page = await open("About.html");
  await page.waitForSelector(".skip-link", { state: "attached" });
  await page.keyboard.press("Tab");
  assert.equal(await focused(page), "skip-link");
  await page.keyboard.press("Enter");
  assert.equal(await focused(page), "main");
  assert.equal(url(page), "About.html");
});
check("the Dashboard offers to try again when the bookings don't load", async () => {
  let broken = true;
  const page = await open("Dashboard.html", { as: makeAccount(), before: context => context.route("**/get_bookings.php*", route => broken ? route.abort() : route.continue()) });
  const again = page.getByRole("button", { name: "Try again" }).first();
  await again.waitFor();
  broken = false;
  await again.click();
  await page.waitForSelector("#upcomingBookings p");
  await again.waitFor({ state: "detached" });
});
