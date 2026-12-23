document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const resultBox = document.getElementById("loginResult");
  const emailField = document.getElementById("loginEmail");
  const passwordField = document.getElementById("loginPassword");

  wirePasswordToggle("toggleLoginPassword", "loginPassword");

  function leavePage() {
    // Back to the page that sent them here (e.g. Booking.html), if any
    window.location.href = safeNextPage() || "index.html";
  }

  // Already logged in: nothing to do here
  fetchSession()
    .then(session => { if (session.loggedIn) leavePage(); })
    .catch(err => console.error("Session check failed:", err));

  loginForm.addEventListener("submit", async e => {
    e.preventDefault();
    resultBox.replaceChildren(); // only ever show the message for this attempt

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailField.value.trim())) {
      showResult(resultBox, "That email address doesn't look right.", "error", emailField);
      return;
    }
    if (passwordField.value.trim().length < 8) {
      showResult(resultBox, "That password is too short. Passwords have at least 8 characters.", "error", passwordField);
      return;
    }

    const submitBtn = loginForm.querySelector('button[type="submit"]');
    setButtonLoading(submitBtn, "Logging in...");
    try {
      // Another tab may have logged in or out since this page opened
      const session = await fetchSession({ fresh: true });
      const formData = new FormData(loginForm);
      formData.append("csrf_token", session.csrfToken);
      const result = await callServer("login", formData);
      if (result.success) {
        leavePage();
        return;
      }
      showResult(resultBox, result.error || "That email and password don't match.");
    } catch (err) {
      console.error("Error during login:", err);
      showResult(resultBox, "We couldn't reach the server. Please try again in a moment.");
    }
    clearButtonLoading(submitBtn);
  });
});
