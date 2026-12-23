// ================================
// Shared UI helpers — included on every page, before every other script.
//   escapeHtml(value)          — for any text inserted via innerHTML
//   showToast(message, type)   — on-page message instead of alert(); type: "success" | "error" | "info"
//   redirectWithMessage(page, msgKey, next) — navigate, then show a message on arrival
//   safeNextPage()             — the ?next= page to return to after login, if it's one of ours
//   currentPage()              — this page and its choices, e.g. "Booking.html?people=4", for ?next=
//   callServer(endpoint, body) — POST to Assets/PHP/<endpoint>.php; throws if there's no usable answer
//   fetchSession({ fresh })    — check_session.php's answer, asked once per page unless fresh
//   tokenFor(email)            — { token } for a request, or { error } if the login changed meanwhile
//   showResult(box, message, type, field) — the message box under a form
//   cafeNow()                  — { date, time } in Surabaya, whatever the visitor's own timezone
//   prettyDate(iso)            — "2026-12-25" as "Friday, 25 December 2026"
//   openDialog(el, focusEl) / closeDialog(el) — popups that keep the keyboard inside
// ================================

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Messages that can be passed between pages as ?msg=<key> (never free text,
// so a crafted link can't put arbitrary words on the page).
const FLASH_MESSAGES = {
  login_required: ["Please log in to continue.", "info"],
  logged_out: ["You're logged out. See you soon!", "success"],
  password_reset: ["Password changed, and we've logged you out on every device. Log in with your new one.", "success"]
};

function showToast(message, type = "info") {
  let region = document.getElementById("toastRegion");
  if (!region) {
    region = document.createElement("div");
    region.id = "toastRegion";
    region.className = "toast-region";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.appendChild(region);
  }

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  region.appendChild(toast);

  // Errors stay a little longer so they can be read
  setTimeout(() => {
    toast.classList.add("toast-leaving");
    setTimeout(() => toast.remove(), 300);
  }, type === "error" ? 6000 : 4000);
}

// Only our own pages, like "Booking.html" or "Collection.html?players=4&time=hour".
// Never another site or a path: nothing but plain choices can follow the name.
function isSafePage(page) {
  return typeof page === "string" && /^[A-Za-z-]+\.html(\?[A-Za-z]+=[\w%+.-]*(&[A-Za-z]+=[\w%+.-]*)*)?$/.test(page);
}

function redirectWithMessage(page, msgKey, next) {
  const params = new URLSearchParams();
  if (msgKey) params.set("msg", msgKey);
  if (next && isSafePage(next)) params.set("next", next);
  const query = params.toString();
  window.location.href = query ? `${page}?${query}` : page;
}

function safeNextPage() {
  const next = new URLSearchParams(window.location.search).get("next");
  return isSafePage(next) ? next : null;
}

function currentPage() {
  const page = (window.location.pathname.split("/").pop() || "index.html") + window.location.search;
  return isSafePage(page) ? page : null;
}

// Every request goes through here. `body` is FormData, or a plain object that's
// sent as JSON. An answer that never comes counts as "can't reach the server"
// after 20 seconds, so a button can't stay on "Booking..." for ever.
async function callServer(endpoint, body) {
  const options = { method: "POST", signal: AbortSignal.timeout(20000) };
  if (body instanceof FormData) {
    options.body = body;
  } else if (body) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(`Assets/PHP/${endpoint}.php`, options);
  const result = await response.json();
  return { ok: response.ok, status: response.status, ...result };
}

// "Not logged in" and "couldn't reach the server" are different answers: the
// first returns { loggedIn: false }, the second throws.
// The navbar and the page share one request. On a first visit two of them could
// each start a session of their own, and only one would survive.
let sessionRequest = null;

function fetchSession({ fresh = false } = {}) {
  if (!sessionRequest || fresh) {
    const request = callServer("check_session").then(result => {
      if (!result.ok) throw new Error(`HTTP error! status: ${result.status}`);
      return result;
    });
    sessionRequest = request;
    request.catch(() => { if (sessionRequest === request) sessionRequest = null; }); // the next call tries again
  }
  return sessionRequest;
}

// Someone can log out, or in with another account, in a second tab while this
// page is open. So before a request that changes something, get the token that's
// good now and make sure it still belongs to the account this page shows.
async function tokenFor(email) {
  const session = await fetchSession({ fresh: true });
  if (!session.loggedIn) return { error: "You've been logged out. Log in again in another tab, then press the button once more." };
  if (session.user.email !== email) return { error: `You're logged in as ${session.user.email} now. Refresh the page to use that account.` };
  return { token: session.csrfToken };
}

// Back and forward can bring a page back exactly as it was left. If the login
// changed in the meantime, start it fresh.
window.addEventListener("pageshow", async e => {
  if (!e.persisted || !sessionRequest) return;
  try {
    const before = await sessionRequest;
    const now = await fetchSession({ fresh: true });
    if (before.user?.email !== now.user?.email || before.user?.name !== now.user?.name || before.user?.avatar !== now.user?.avatar) window.location.reload();
  } catch (err) {
    console.error("Couldn't check the login again:", err);
  }
});

// The message box under a form. `field` is the input to fix, if there is one: it
// gets the focus, and it's marked as wrong until the visitor changes it.
function showResult(box, message, type = "error", field = null) {
  const line = document.createElement("p");
  line.className = type === "error" ? "form-error" : "form-success";
  line.textContent = message;
  box.replaceChildren(line);
  if (field) {
    field.setAttribute("aria-invalid", "true");
    field.addEventListener("input", () => field.removeAttribute("aria-invalid"), { once: true });
    field.focus();
  }
}

// Booking dates and times are café time (WIB), and the server checks them that
// way. Both parts are plain strings ("2026-12-17", "18:05") that compare in order.
function cafeNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  }).formatToParts(new Date());
  const get = type => parts.find(p => p.type === type).value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

// Adds days to a "YYYY-MM-DD" string.
function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function prettyDate(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).replace(/^(\w+) /, "$1, "); // some browsers leave the comma out
}

// While a popup is open, Tab stays inside it. Closing it puts the focus back
// where it was.
let dialogOpener = null;

function trapTab(e) {
  if (e.key !== "Tab") return;
  const items = [...e.currentTarget.querySelectorAll("a[href], button, input, textarea, select")]
    .filter(el => !el.disabled && el.offsetParent !== null);
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function openDialog(dialog, focusEl) {
  dialogOpener = document.activeElement;
  dialog.classList.remove("hidden");
  dialog.addEventListener("keydown", trapTab);
  focusEl?.focus();
}

function closeDialog(dialog) {
  dialog.classList.add("hidden");
  dialog.removeEventListener("keydown", trapTab);
  dialogOpener?.focus();
  dialogOpener = null;
}

// After a list is drawn again, the button that had the focus is gone. Put the
// focus on the list's heading, so the keyboard and screen readers keep their place.
function focusHeading(heading) {
  if (!heading) return;
  heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
}

// Same rule as clean_name() in security.php: letters (any language), spaces, ' ’ - .
const NAME_RULE = "Names can use letters, spaces, apostrophes ('), hyphens (-) and periods (.), and have to start with a letter.";
const isGoodName = name => /^\p{L}[\p{L}\p{M} '’.\-]*$/u.test(name);

// Show/hide button inside .password-wrapper (Login, Signup, Forgot-password, Dashboard).
// The button carries aria-pressed + a label that says what pressing it does.
const EYE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

function wirePasswordToggle(buttonId, inputId) {
  const button = document.getElementById(buttonId);
  const input = document.getElementById(inputId);
  if (!button || !input) return;
  button.innerHTML = EYE_ICON;
  button.addEventListener("click", () => {
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    button.innerHTML = showing ? EYE_ICON : EYE_OFF_ICON;
    button.setAttribute("aria-pressed", String(!showing));
    button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
  });
}

// Show any ?msg= flash message, then drop it from the address bar so a
// refresh doesn't repeat it (?next= is kept for Login.js).
document.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);
  const key = params.get("msg");
  if (!key) return;
  if (FLASH_MESSAGES[key]) showToast(...FLASH_MESSAGES[key]);
  params.delete("msg");
  const query = params.toString();
  history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : "") + window.location.hash);
});
