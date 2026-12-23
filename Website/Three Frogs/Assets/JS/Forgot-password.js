document.addEventListener("DOMContentLoaded", () => {
  const token = new URLSearchParams(window.location.search).get("token");
  const requestForm = document.getElementById("requestForm");
  const requestResult = document.getElementById("requestResult");
  const forgotForm = document.getElementById("forgotForm");
  const forgotResult = document.getElementById("forgotResult");

  wirePasswordToggle("toggleForgotPassword", "newPassword");

  if (token) {
    // A reset link always works, even in a browser that's still logged in
    document.getElementById("requestStep").classList.add("hidden");
    document.getElementById("resetStep").classList.remove("hidden");
  } else {
    fetchSession()
      .then(session => { if (session.loggedIn) window.location.href = "Dashboard.html"; })
      .catch(err => console.error("Session check failed:", err));
  }

  // ── Step 1: request reset link ──
  requestForm.addEventListener("submit", async e => {
    e.preventDefault();
    const submitBtn = requestForm.querySelector("button[type='submit']");
    setButtonLoading(submitBtn, "Sending...");
    requestResult.replaceChildren();
    try {
      const formData = new FormData();
      formData.append("email", document.getElementById("resetEmail").value.trim());
      const result = await callServer("request_reset", formData);
      if (result.success) {
        showResult(requestResult, "If we have an account with that email, we've sent it a reset link. Check your inbox and spam folder.", "success");
        requestForm.reset();
      } else {
        showResult(requestResult, result.error || "Something went wrong. Please try again in a moment.");
      }
    } catch (err) {
      console.error("Request reset error:", err);
      showResult(requestResult, "We couldn't reach the server. Please try again in a moment.");
    }
    clearButtonLoading(submitBtn);
  });

  // ── Step 2: execute reset ──
  forgotForm.addEventListener("submit", async e => {
    e.preventDefault();
    const passwordField = document.getElementById("newPassword");
    forgotResult.replaceChildren();
    if (passwordField.value.trim().length < 8) {
      showResult(forgotResult, "Your password needs at least 8 characters.", "error", passwordField);
      return;
    }

    const submitBtn = forgotForm.querySelector("button[type='submit']");
    setButtonLoading(submitBtn, "Resetting...");
    try {
      const formData = new FormData();
      formData.append("token", token);
      formData.append("password", passwordField.value);
      const result = await callServer("forgot_password", formData);
      if (result.success) {
        forgotResult.innerHTML = `
          <h2>Password changed</h2>
          <p>Taking you to the login page…</p>
        `;
        setTimeout(() => redirectWithMessage("Login.html", "password_reset"), 1500);
        return;
      }
      showResult(forgotResult, result.error || "We couldn't reset your password. Please try again.");
    } catch (err) {
      console.error("Reset password error:", err);
      showResult(forgotResult, "We couldn't reach the server. Please try again in a moment.");
    }
    clearButtonLoading(submitBtn);
  });
});
