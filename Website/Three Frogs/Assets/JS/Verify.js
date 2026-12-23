// ================================
// "Resend verification email" button — shared by Dashboard.html and Booking.html.
// Needs Notify.js and Loading.js loaded first.
// ================================

// email:      the account this page shows
// onVerified: called if the server says the email is already verified
function wireResendVerification(button, resultEl, email, onVerified) {
  if (!button) return;

  button.addEventListener("click", async () => {
    setButtonLoading(button, "Sending...");
    resultEl.textContent = "";

    try {
      const { token, error } = await tokenFor(email);
      if (error) {
        clearButtonLoading(button);
        showResult(resultEl, error);
        return;
      }
      const formData = new FormData();
      formData.append("csrf_token", token);
      const result = await callServer("resend_verification", formData);
      clearButtonLoading(button);

      if (result.success && result.alreadyVerified) {
        onVerified();
      } else if (result.success) {
        showResult(resultEl, "Sent. Check your inbox (and spam folder) for the new link.", "success");
      } else {
        showResult(resultEl, result.error || "We couldn't send the email. Please try again later.");
      }
    } catch (err) {
      console.error("Resend verification error:", err);
      clearButtonLoading(button);
      showResult(resultEl, "We couldn't reach the server. Please try again in a moment.");
    }
  });
}
