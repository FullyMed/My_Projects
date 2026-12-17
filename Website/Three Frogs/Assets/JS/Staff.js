// Staff.html — every booking for one date, with café-initiated cancellation.
// Access is decided by the server (staff_bookings.php checks users.is_staff
// in the DB), not by the session's isStaff flag, so a newly granted or
// revoked staff role is respected immediately.
document.addEventListener("DOMContentLoaded", async () => {
  const loadingState = document.getElementById("staffLoadingState");
  const deniedSection = document.getElementById("staffDenied");
  const panel = document.getElementById("staffPanel");
  const dateInput = document.getElementById("staffDate");
  const summary = document.getElementById("staffSummary");
  const hoursGrid = document.getElementById("staffHours");
  const list = document.getElementById("staffBookings");
  const popup = document.getElementById("staffCancelPopup");
  const popupText = document.getElementById("staffCancelText");
  const reasonInput = document.getElementById("staffCancelReason");
  const confirmBtn = document.getElementById("staffConfirmCancel");

  let csrfToken = null;
  let bookings = [];
  let selected = null;
  let latestLoad = 0;

  async function checkSession() {
    const result = await fetchSession();
    csrfToken = result.csrfToken || null;
    return result.loggedIn ? result.user : null;
  }

  function prettyDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  function goToLogin() {
    redirectWithMessage("Login.html", "login_required", "Staff.html");
  }

  let user;
  try {
    user = await checkSession();
  } catch (err) {
    console.error("Session check failed:", err);
    loadingState.textContent = "We couldn't reach the server. Please refresh the page in a moment.";
    return;
  }
  if (!user) {
    goToLogin();
    return;
  }

  // Shows one date. Returns false if the server says this account isn't staff.
  async function loadDate(iso) {
    // Only the newest request may fill the page: with quick clicks on Prev/Next,
    // a slow answer for an earlier date would otherwise land under the new one.
    const load = ++latestLoad;
    dateInput.value = iso;
    bookings = [];
    summary.textContent = prettyDate(iso);
    hoursGrid.innerHTML = "";
    list.innerHTML = `<div class="loading-state"><span class="spinner" aria-hidden="true"></span>Loading bookings…</div>`;

    const response = await fetch("Assets/PHP/staff_bookings.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: iso })
    });
    const result = await response.json();
    if (load !== latestLoad) return true;

    if (response.status === 401) {
      goToLogin();
      return true;
    }
    if (response.status === 403) return false;
    if (!result.success) {
      list.innerHTML = `<p>${escapeHtml(result.error || "We couldn't load the bookings.")}</p>`;
      return true;
    }

    bookings = result.bookings;
    const t = result.totals;
    summary.textContent = `${prettyDate(iso)}: ${t.bookings} booking${t.bookings === 1 ? "" : "s"}, ${t.people} ${t.people === 1 ? "person" : "people"}`;

    hoursGrid.innerHTML = Object.entries(result.hourly).map(([hour, used]) => `
      <div class="staff-hour${used >= result.tableCount ? " is-full" : ""}">
        ${escapeHtml(hour)}
        <strong>${used}/${result.tableCount}</strong>
      </div>
    `).join("");

    list.innerHTML = bookings.length === 0
      ? "<p>No bookings for this date.</p>"
      : bookings.map(b => {
          const cancelled = b.status === "cancelled_by_cafe";
          const differentName = b.account_name && b.account_name !== b.name;
          return `
            <div class="booking-card${cancelled ? " is-cancelled" : ""}">
              <p><strong>${escapeHtml(b.start_time)} - ${escapeHtml(b.end_time)}</strong> · ${escapeHtml(b.people)} ${Number(b.people) === 1 ? "person" : "people"}</p>
              <p><strong>Name:</strong> ${escapeHtml(b.name)}${differentName ? ` <span class="text-muted">(account: ${escapeHtml(b.account_name)})</span>` : ""}</p>
              <p><strong>Email:</strong> <a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a></p>
              ${cancelled ? `<span class="status-badge">Cancelled by the café</span>` : ""}
              ${!cancelled && b.not_ended ? `<button class="cancelBtn" data-id="${escapeHtml(b.id)}">Cancel booking</button>` : ""}
            </div>
          `;
        }).join("");
    return true;
  }

  async function safeLoad(iso) {
    const load = latestLoad + 1;
    try {
      const allowed = await loadDate(iso);
      if (!allowed) {
        panel.classList.add("hidden");
        deniedSection.classList.remove("hidden");
      }
      return allowed;
    } catch (err) {
      console.error("Staff bookings error:", err);
      if (load !== latestLoad) return true;
      list.innerHTML = "<p>We couldn't reach the server. Please try again in a moment.</p>";
      return true;
    }
  }

  const allowed = await safeLoad(cafeNow().date);
  loadingState.classList.add("hidden");
  if (!allowed) return;
  panel.classList.remove("hidden");

  // The date field can be empty if someone clears it
  const shownDate = () => dateInput.value || cafeNow().date;

  dateInput.addEventListener("change", () => { if (dateInput.value) safeLoad(dateInput.value); });
  document.getElementById("prevDayBtn").addEventListener("click", () => safeLoad(addDays(shownDate(), -1)));
  document.getElementById("nextDayBtn").addEventListener("click", () => safeLoad(addDays(shownDate(), 1)));
  document.getElementById("todayBtn").addEventListener("click", () => safeLoad(cafeNow().date));

  list.addEventListener("click", e => {
    const btn = e.target.closest(".cancelBtn");
    if (!btn) return;
    selected = bookings.find(b => String(b.id) === btn.dataset.id);
    if (!selected) return;
    popupText.textContent = `${selected.name}, ${selected.start_time} - ${selected.end_time} (${selected.people} ${selected.people === 1 ? "person" : "people"}). We'll email the customer, and it won't count toward their monthly cancellations.`;
    reasonInput.value = "";
    openDialog(popup, document.getElementById("staffClosePopup"));
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !popup.classList.contains("hidden")) {
      closeDialog(popup);
      selected = null;
    }
  });

  document.getElementById("staffClosePopup").addEventListener("click", () => {
    closeDialog(popup);
    selected = null;
  });

  confirmBtn.addEventListener("click", async () => {
    if (!selected) return;
    const bookingId = selected.id;
    setButtonLoading(confirmBtn, "Cancelling...");
    try {
      await checkSession(); // fresh CSRF token
      const response = await fetch("Assets/PHP/staff_cancel_booking.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: bookingId, reason: reasonInput.value, csrf_token: csrfToken })
      });
      const result = await response.json();
      clearButtonLoading(confirmBtn);
      closeDialog(popup);
      selected = null;
      if (result.success) {
        showToast(result.emailSent
          ? "Booking cancelled. We've emailed the customer."
          : "Booking cancelled, but the email didn't go through. Please contact the customer yourself.",
          result.emailSent ? "success" : "error");
      } else {
        showToast(result.error || "Couldn't cancel the booking.", "error");
      }
      safeLoad(shownDate());
    } catch (err) {
      console.error("Staff cancel error:", err);
      clearButtonLoading(confirmBtn);
      showToast("We couldn't reach the server. Please try again in a moment.", "error");
    }
  });
});
