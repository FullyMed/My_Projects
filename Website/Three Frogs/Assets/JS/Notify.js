// ================================
// Shared UI helpers — included on every page, before every other script.
//   escapeHtml(value)          — for any text inserted via innerHTML
//   showToast(message, type)   — on-page message instead of alert(); type: "success" | "error" | "info"
//   redirectWithMessage(page, msgKey, next) — navigate, then show a message on arrival
//   safeNextPage()             — the ?next= page to return to after login, if it's one of ours
//   fetchSession()             — check_session.php's answer; throws if the server can't be reached
//   cafeNow()                  — { date, time } in Surabaya, whatever the visitor's own timezone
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
  session_error: ["We couldn't check your session. Please log in again.", "error"],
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

// Only bare page names like "Booking.html" — never another site or a path.
function isSafePage(page) {
  return typeof page === "string" && /^[A-Za-z-]+\.html$/.test(page);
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

// "Not logged in" and "couldn't reach the server" are different answers: the
// first returns { loggedIn: false }, the second throws.
async function fetchSession() {
  const response = await fetch("Assets/PHP/check_session.php", { method: "POST" });
  if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
  return response.json();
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

// Show/hide button inside .password-wrapper (Login, Signup, Forgot-password).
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

function currentPageName() {
  const name = window.location.pathname.split("/").pop();
  return isSafePage(name) ? name : null;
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
