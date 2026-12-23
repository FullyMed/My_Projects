document.addEventListener("DOMContentLoaded", async () => {
  const bookingForm = document.getElementById("bookingForm");
  const bookingSection = document.querySelector(".booking-form");
  const bookingResult = document.getElementById("bookingResult");
  const loadingState = document.getElementById("bookingLoadingState");
  const verifyNotice = document.getElementById("verifyNotice");
  const nameField = document.getElementById("name");
  const emailField = document.getElementById("email");
  const dateField = document.getElementById("date");
  const startField = document.getElementById("start-time");
  const endField = document.getElementById("end-time");
  const peopleField = document.getElementById("people");
  const hourList = document.getElementById("bookingHours");
  const hourHint = document.getElementById("bookingHoursHint");

  // Keep in sync with Assets/PHP/booking_rules.php
  const OPEN_TIME = "12:00";
  const CLOSE_TIME = "22:00";
  const MAX_PEOPLE = 8;
  const MAX_DAYS_AHEAD = 30;

  // Come back to this page, "?people=4" included
  document.getElementById("authPopupLoginBtn").addEventListener("click", () => {
    window.location.href = `Login.html?next=${encodeURIComponent(currentPage() || "Booking.html")}`;
  });
  document.getElementById("authPopupSignupBtn").addEventListener("click", () => {
    window.location.href = "Signup.html";
  });

  const lastBookableDate = () => addDays(cafeNow().date, MAX_DAYS_AHEAD);

  let user;
  try {
    const session = await fetchSession();
    user = session.loggedIn ? session.user : null;
  } catch (error) {
    console.error("Session check failed:", error);
    loadingState.textContent = "We couldn't reach the server. Please refresh the page in a moment.";
    return;
  }
  loadingState.classList.add("hidden");

  if (!user) {
    openDialog(document.getElementById("authPopup"), document.getElementById("authPopupLoginBtn"));
    return;
  }

  // Unverified accounts see the "verify your email" notice instead of the form.
  function showVerifyNotice() {
    bookingSection.classList.add("hidden");
    document.getElementById("verifyNoticeEmail").textContent = user.email;
    verifyNotice.classList.remove("hidden");
  }

  wireResendVerification(
    document.getElementById("resendVerificationBtn"),
    document.getElementById("resendVerificationResult"),
    user.email,
    () => window.location.reload()
  );

  if (!user.emailVerified) {
    showVerifyNotice();
    return;
  }

  // The `hidden` class lives on the wrapping <section>, not the <form>.
  bookingSection.classList.remove("hidden");

  // The booking always belongs to the account, so its email can't be changed here
  emailField.value = user.email;
  emailField.readOnly = true;
  if (!nameField.value) nameField.value = user.name;

  // "Book a table for 4" on the home page links here as ?people=4. It only
  // fills the field; the visitor can change it, and the server checks it.
  const wanted = new URLSearchParams(window.location.search).get("people") || "";
  if (!peopleField.value && /^[1-9]$/.test(wanted) && Number(wanted) <= MAX_PEOPLE) peopleField.value = wanted;
  dateField.min = cafeNow().date;
  dateField.max = lastBookableDate();

  // ── The hours of the chosen day, with the free tables in each ──
  // Tap one hour to fill in the times, then a later one to stay longer. The
  // time fields still take any minute; the server has the last word.
  let hours = [];
  let latestLoad = 0;

  const canPick = hour => hour.free > 0 && !hour.past && !hour.yours;

  function hourNote(hour) {
    if (hour.past) return "Past";
    if (hour.yours) return "Yours";
    return hour.free === 0 ? "Full" : `${hour.free} free`;
  }

  function markChosenHours() {
    const start = startField.value.slice(0, 5);
    const end = endField.value.slice(0, 5);
    hourList.querySelectorAll("button").forEach((button, i) => {
      const chosen = Boolean(start && end) && hours[i].start < end && hours[i].end > start;
      button.setAttribute("aria-pressed", String(chosen));
    });
  }

  async function loadHours() {
    // Only the newest request may fill the list (quick changes of date)
    const load = ++latestLoad;
    const date = dateField.value;
    if (!date || date < dateField.min || date > dateField.max) {
      hours = [];
      hourList.replaceChildren();
      hourHint.textContent = "Pick a date to see which hours still have a free table.";
      return;
    }
    hourList.setAttribute("aria-busy", "true");
    let result;
    try {
      result = await callServer("availability", { date });
    } catch (error) {
      console.error("Couldn't load the free tables:", error);
      result = {};
    }
    if (load !== latestLoad) return;
    hourList.removeAttribute("aria-busy");
    if (!result.success) {
      hours = [];
      hourList.replaceChildren();
      hourHint.textContent = "We couldn't load the free tables. You can still fill in the times yourself.";
      return;
    }
    hours = result.hours;
    hourHint.textContent = hours.some(canPick)
      ? `Free tables on ${prettyDate(date)}. Tap the hour you'll arrive, then a later one to stay longer.`
      : `There's nothing left to book on ${prettyDate(date)}. Try another day.`;
    hourList.innerHTML = hours.map((hour, i) => `
      <li><button type="button" class="hour" data-hour="${i}" aria-pressed="false"${canPick(hour) ? "" : " disabled"}>
        <span class="hour-time">${escapeHtml(hour.start)}</span>
        <span class="hour-note">${escapeHtml(hourNote(hour))}</span>
      </button></li>`).join("");
    markChosenHours();
  }

  hourList.addEventListener("click", e => {
    const button = e.target.closest("button[data-hour]");
    if (!button) return;
    const tapped = Number(button.dataset.hour);
    const from = hours.findIndex(hour => hour.start === startField.value.slice(0, 5));
    const isOneHour = from >= 0 && endField.value.slice(0, 5) === hours[from].end;
    // A later hour stretches the first one, if a table is free all the way
    if (isOneHour && tapped > from && hours.slice(from, tapped + 1).every(canPick)) {
      endField.value = hours[tapped].end;
    } else {
      startField.value = hours[tapped].start;
      endField.value = hours[tapped].end;
    }
    markChosenHours();
  });
  [startField, endField].forEach(field => field.addEventListener("input", markChosenHours));
  dateField.addEventListener("change", loadHours);
  loadHours(); // the browser may have filled the date in again after a refresh

  // ── Sending the booking ──
  // What's wrong with the form, as [message, field], or null if it's fine
  function problem() {
    const start = startField.value.slice(0, 5);
    const end = endField.value.slice(0, 5);
    const people = Number(peopleField.value);
    const now = cafeNow();
    const empty = [nameField, dateField, startField, endField, peopleField].find(field => !field.value.trim());
    if (empty) return ["Please fill in every field.", empty];
    if (dateField.value < now.date) return ["That date has already passed.", dateField];
    if (dateField.value > lastBookableDate()) return [`You can book up to ${MAX_DAYS_AHEAD} days ahead.`, dateField];
    if (start < OPEN_TIME || end > CLOSE_TIME) return [`We take bookings between ${OPEN_TIME} and ${CLOSE_TIME}.`, start < OPEN_TIME ? startField : endField];
    if (end <= start) return ["The end time needs to be after the start time.", endField];
    if (dateField.value === now.date && start <= now.time) return ["That start time has already passed today. Pick a later one.", startField];
    if (!Number.isInteger(people) || people < 1 || people > MAX_PEOPLE) return [`A booking can be for 1 to ${MAX_PEOPLE} people.`, peopleField];
    return null;
  }

  bookingForm.addEventListener("submit", async e => {
    e.preventDefault();
    bookingResult.replaceChildren();
    const wrong = problem();
    if (wrong) {
      showResult(bookingResult, wrong[0], "error", wrong[1]);
      return;
    }

    const submitBtn = bookingForm.querySelector('button[type="submit"]');
    setButtonLoading(submitBtn, "Booking...");
    const name = nameField.value.trim();
    try {
      const { token, error } = await tokenFor(user.email);
      if (error) {
        showResult(bookingResult, error);
        clearButtonLoading(submitBtn);
        return;
      }
      const result = await callServer("booking", {
        name,
        date: dateField.value,
        start: startField.value.slice(0, 5),
        end: endField.value.slice(0, 5),
        people: Number(peopleField.value),
        csrf_token: token
      });
      clearButtonLoading(submitBtn);

      if (result.success) {
        const b = result.booking;
        const emailLine = result.emailSent
          ? `<p>We've emailed a confirmation to <strong>${escapeHtml(user.email)}</strong>.</p>`
          : `<p>You can see this booking any time on your <a href="Dashboard.html">Dashboard</a>.</p>`;
        bookingResult.innerHTML = `
          <h2>You're booked!</h2>
          <p>Thanks, <strong>${escapeHtml(name)}</strong>. We've saved a table for <strong>${escapeHtml(b.people)} ${b.people === 1 ? "person" : "people"}</strong> on <strong>${escapeHtml(prettyDate(b.date))}</strong>, <strong>${escapeHtml(b.start)}</strong> to <strong>${escapeHtml(b.end)}</strong>.</p>
          ${emailLine}
        `;
        bookingForm.reset();
        // Fill in again what reset() clears
        emailField.value = user.email;
        nameField.value = user.name;
        loadHours();
        focusHeading(bookingResult.querySelector("h2"));
        bookingResult.scrollIntoView({ block: "nearest" });
      } else if (result.code === "email_unverified") {
        showVerifyNotice();
      } else {
        showResult(bookingResult, result.error || "We couldn't make that booking. Please try again.");
        if (result.status === 409) loadHours(); // someone else was faster: show what's left
      }
    } catch (error) {
      console.error("Booking error:", error);
      clearButtonLoading(submitBtn);
      showResult(bookingResult, "We couldn't reach the server. Check your Dashboard to see if the booking went through before you try again.");
    }
  });
});
