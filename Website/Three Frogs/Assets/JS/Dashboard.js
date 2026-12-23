document.addEventListener("DOMContentLoaded", async () => {
  const loadingState = document.getElementById("dashboardLoadingState");
  const dashboard = document.querySelector(".dashboard-container");
  const userInfo = document.getElementById("userInfo");
  const currentAvatar = document.getElementById("currentAvatar");
  const editAvatarBtn = document.getElementById("editAvatarBtn");
  const avatarPicker = document.getElementById("avatarChangeContainer");
  const avatarForm = document.getElementById("changeAvatarForm");
  const avatarMsg = document.getElementById("avatarUpdateMessage");
  const nameForm = document.getElementById("changeNameForm");
  const nameField = document.getElementById("newName");
  const nameMsg = document.getElementById("nameUpdateMessage");
  const passwordForm = document.getElementById("changePasswordForm");
  const currentPassword = document.getElementById("currentPassword");
  const newPassword = document.getElementById("newPassword");
  const passwordMsg = document.getElementById("passwordUpdateMessage");
  const upcomingHeading = document.getElementById("upcomingHeading");
  const upcomingContainer = document.getElementById("upcomingBookings");
  const historyContainer = document.getElementById("bookingHistory");
  const verifyNotice = document.getElementById("verifyNotice");
  const popup = document.getElementById("cancelPopup");
  const cancelText = document.getElementById("cancelText");
  const confirmCancel = document.getElementById("confirmCancel");
  const closePopup = document.getElementById("closePopup");
  const logoutBtn = document.getElementById("logoutBtn");

  const NO_SERVER = "We couldn't reach the server. Please try again in a moment.";
  const goToLogin = () => redirectWithMessage("Login.html", "login_required", "Dashboard.html");

  let user = null;
  let upcomingBookings = [];
  let selectedBooking = null;
  let remainingCancels = 2;
  let cancelLimit = 2;

  try {
    const session = await fetchSession();
    user = session.loggedIn ? session.user : null;
  } catch (error) {
    console.error("Session check failed:", error);
    loadingState.textContent = "We couldn't reach the server. Please refresh the page in a moment.";
    return;
  }
  if (!user) {
    goToLogin();
    return;
  }

  loadingState.classList.add("hidden");
  dashboard.classList.remove("hidden");

  // ── Profile ──
  function showUser() {
    currentAvatar.src = user.avatar;
    userInfo.innerHTML = `
      <p><strong>Name:</strong> ${escapeHtml(user.name)}</p>
      <p><strong>Email:</strong> ${escapeHtml(user.email)}</p>
    `;
    const navAvatar = document.querySelector(".nav-avatar");
    if (navAvatar) navAvatar.src = user.avatar;
    const navName = document.querySelector(".nav-name");
    if (navName) navName.textContent = user.name;
    // Start the forms on what the account has now
    const radio = [...avatarForm.elements.newAvatar].find(r => r.value === user.avatar);
    if (radio) radio.checked = true;
    nameField.value = user.name;
  }
  showUser();

  if (!user.emailVerified) verifyNotice.classList.remove("hidden");
  wireResendVerification(
    document.getElementById("resendVerificationBtn"),
    document.getElementById("resendVerificationResult"),
    user.email,
    () => {
      verifyNotice.classList.add("hidden");
      showToast("Your email is already verified, so you're all set to book.", "success");
    }
  );

  editAvatarBtn.addEventListener("click", () => {
    const isHidden = avatarPicker.classList.toggle("hidden");
    editAvatarBtn.setAttribute("aria-expanded", String(!isHidden));
  });

  wirePasswordToggle("toggleCurrentPassword", "currentPassword");
  wirePasswordToggle("toggleNewPassword", "newPassword");

  // The three small forms work the same way: send, then say how it went.
  function wireForm(form, box, endpoint, { busy, fields, check, done }) {
    form.addEventListener("submit", async e => {
      e.preventDefault();
      box.replaceChildren();
      const wrong = check?.();
      if (wrong) {
        showResult(box, wrong[0], "error", wrong[1]);
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      setButtonLoading(button, busy);
      try {
        const { token, error } = await tokenFor(user.email);
        if (error) {
          showResult(box, error);
        } else {
          const formData = new FormData();
          Object.entries(fields()).forEach(([key, value]) => formData.append(key, value));
          formData.append("csrf_token", token);
          const result = await callServer(endpoint, formData);
          if (result.success) showResult(box, done(result), "success");
          else showResult(box, result.error || "We couldn't save that. Please try again.", "error", result.code === "wrong_password" ? currentPassword : null);
        }
      } catch (err) {
        console.error(`${endpoint} error:`, err);
        showResult(box, NO_SERVER);
      }
      clearButtonLoading(button);
    });
  }

  wireForm(avatarForm, avatarMsg, "update_avatar", {
    busy: "Saving...",
    fields: () => ({ avatar: avatarForm.elements.newAvatar.value }),
    done: () => {
      user.avatar = avatarForm.elements.newAvatar.value;
      showUser();
      return "Avatar saved.";
    }
  });

  wireForm(nameForm, nameMsg, "update_name", {
    busy: "Saving...",
    fields: () => ({ name: nameField.value }),
    check: () => {
      const name = nameField.value.trim();
      if (!name) return ["Please enter your name.", nameField];
      return isGoodName(name) ? null : [NAME_RULE, nameField];
    },
    done: result => {
      user.name = result.name;
      showUser();
      return "Name saved. Bookings you've already made keep the old one.";
    }
  });

  wireForm(passwordForm, passwordMsg, "change_password", {
    busy: "Saving...",
    fields: () => ({ current_password: currentPassword.value, new_password: newPassword.value }),
    check: () => {
      if (!currentPassword.value.trim()) return ["Please enter your current password.", currentPassword];
      return newPassword.value.trim().length < 8 ? ["Your new password needs at least 8 characters.", newPassword] : null;
    },
    done: () => {
      passwordForm.reset();
      return "Password changed. We've logged out your other devices.";
    }
  });

  // ── Bookings ──
  function bookingCard(b, withCancel) {
    const cancelledByCafe = b.status === "cancelled_by_cafe";
    return `
      <div class="booking-card${cancelledByCafe ? " is-cancelled" : ""}">
        <p><strong>${escapeHtml(prettyDate(b.date))}</strong></p>
        <p>${escapeHtml(b.start_time)} to ${escapeHtml(b.end_time)}, ${escapeHtml(b.people)} ${Number(b.people) === 1 ? "person" : "people"}</p>
        ${cancelledByCafe ? `<span class="status-badge">Cancelled by the café</span>` : ""}
        ${withCancel && !cancelledByCafe ? `<button type="button" class="cancelBtn" data-id="${escapeHtml(b.id)}" aria-label="Cancel your booking on ${escapeHtml(prettyDate(b.date))}">Cancel</button>` : ""}
      </div>
    `;
  }

  async function loadBookings() {
    upcomingContainer.innerHTML = `<div class="loading-state"><span class="spinner" aria-hidden="true"></span>Loading your bookings…</div>`;
    historyContainer.innerHTML = "";
    try {
      const result = await callServer("get_bookings");
      if (result.status === 401) {
        goToLogin();
        return;
      }
      if (!result.success) throw new Error(result.error);
      remainingCancels = result.remaining_cancels;
      cancelLimit = result.cancel_limit;
      renderBookings(result.bookings);
    } catch (err) {
      console.error("Couldn't load the bookings:", err);
      upcomingContainer.innerHTML = `<p>We couldn't load your bookings.</p><button type="button" class="retryBtn">Try again</button>`;
    }
  }

  function renderBookings(bookings) {
    // "YYYY-MM-DD HH:MM" in café time, like the bookings themselves
    const cafe = cafeNow();
    const now = `${cafe.date} ${cafe.time}`;
    upcomingBookings = bookings.filter(b => `${b.date} ${b.end_time}` > now);
    const history = bookings.filter(b => `${b.date} ${b.end_time}` <= now);

    // Bookings that have already started stay in "Upcoming" until they end,
    // but can no longer be cancelled (cancel_booking.php enforces the same rule).
    upcomingContainer.innerHTML = upcomingBookings.length === 0
      ? `<p>No upcoming bookings. <a href="Booking.html">Book a table</a></p>`
      : upcomingBookings.map(b => bookingCard(b, `${b.date} ${b.start_time}` > now)).join("");

    // Most recent first
    historyContainer.innerHTML = history.length === 0
      ? "<p>No past bookings yet.</p>"
      : history.reverse().map(b => bookingCard(b, false)).join("");
  }

  // One delegated listener survives every re-render of the list
  upcomingContainer.addEventListener("click", e => {
    if (e.target.closest(".retryBtn")) {
      loadBookings();
      focusHeading(upcomingHeading);
      return;
    }
    const btn = e.target.closest(".cancelBtn");
    if (!btn) return;

    selectedBooking = upcomingBookings.find(b => String(b.id) === btn.dataset.id);
    if (!selectedBooking) return;

    if (remainingCancels > 0) {
      cancelText.textContent =
        `${prettyDate(selectedBooking.date)}, ${selectedBooking.start_time} to ${selectedBooking.end_time}. ` +
        `You have ${remainingCancels} of ${cancelLimit} cancellations left this month.`;
      // Start on the safe choice, so Enter or Space can't cancel by accident
      openDialog(popup, closePopup);
    } else {
      showToast(`You've already used your ${cancelLimit} cancellations this month, so you can't cancel this one online.`, "error");
    }
  });

  // While a cancellation is being sent the dialog stays: closing it would look
  // like it had been called off.
  function keepBooking() {
    if (popup.classList.contains("hidden") || confirmCancel.disabled) return;
    closeDialog(popup);
    selectedBooking = null;
  }
  closePopup.addEventListener("click", keepBooking);
  document.addEventListener("keydown", e => { if (e.key === "Escape") keepBooking(); });

  confirmCancel.addEventListener("click", async () => {
    if (!selectedBooking) return;
    setButtonLoading(confirmCancel, "Cancelling...");
    closePopup.disabled = true;
    let message;
    let type = "error";
    try {
      const { token, error } = await tokenFor(user.email);
      if (error) {
        message = error;
      } else {
        const result = await callServer("cancel_booking", { id: selectedBooking.id, csrf_token: token });
        type = result.success ? "success" : "error";
        message = result.success ? "Booking cancelled." : result.error || "We couldn't cancel that booking. Please try again.";
      }
    } catch (err) {
      console.error("Cancel booking error:", err);
      message = NO_SERVER;
    }
    clearButtonLoading(confirmCancel);
    closePopup.disabled = false;
    closeDialog(popup);
    selectedBooking = null;
    showToast(message, type);
    focusHeading(upcomingHeading); // the button that opened the dialog is about to go
    loadBookings();
  });

  logoutBtn.addEventListener("click", () => logOut(logoutBtn));

  loadBookings();
});
