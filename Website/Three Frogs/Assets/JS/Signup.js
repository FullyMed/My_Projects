document.addEventListener("DOMContentLoaded", () => {
  const signupForm = document.getElementById("signupForm");
  const resultBox = document.getElementById("signupResult");
  const nameField = document.getElementById("signupName");
  const emailField = document.getElementById("signupEmail");
  const passwordField = document.getElementById("signupPassword");
  let signingUp = false;

  wirePasswordToggle("toggleSignupPassword", "signupPassword");

  // Already logged in: nothing to do here
  fetchSession()
    .then(session => { if (session.loggedIn && !signingUp) window.location.href = "index.html"; })
    .catch(err => console.error("Session check failed:", err));

  signupForm.addEventListener("submit", async e => {
    e.preventDefault();
    resultBox.replaceChildren();

    const name = nameField.value.trim().replace(/\s+/g, " ");
    if (!name) {
      showResult(resultBox, "Please enter your name.", "error", nameField);
      return;
    }
    if (!isGoodName(name)) {
      showResult(resultBox, NAME_RULE, "error", nameField);
      return;
    }
    const email = emailField.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showResult(resultBox, "That email address doesn't look right.", "error", emailField);
      return;
    }
    if (passwordField.value.trim().length < 8) {
      showResult(resultBox, "Your password needs at least 8 characters.", "error", passwordField);
      return;
    }

    const submitBtn = signupForm.querySelector('button[type="submit"]');
    setButtonLoading(submitBtn, "Signing up...");
    signingUp = true;
    try {
      const session = await fetchSession({ fresh: true });
      const formData = new FormData(signupForm);
      formData.append("csrf_token", session.csrfToken);
      const result = await callServer("signup", formData);
      if (result.success) {
        const emailNote = result.verificationEmailSent
          ? `We've sent a verification link to <strong>${escapeHtml(email)}</strong>. Open it before your first booking.`
          : `Please verify your email before your first booking. You can ask for the link on your Dashboard.`;
        resultBox.innerHTML = `
          <h2>Welcome, ${escapeHtml(result.user.name)}!</h2>
          <p>${emailNote}</p>
          <p>Taking you to your dashboard…</p>
        `;
        signupForm.reset();
        setTimeout(() => { window.location.href = "Dashboard.html"; }, 3500);
        return; // the button stays off: the account exists now
      }
      showResult(resultBox, result.error || "We couldn't create your account. Please try again.");
    } catch (err) {
      console.error("Signup error:", err);
      showResult(resultBox, "We couldn't reach the server. Please try again in a moment.");
    }
    signingUp = false;
    clearButtonLoading(submitBtn);
  });
});
