// ================================
// Shared button loading-state helpers
// Included on every page with a form that makes an async request.
// ================================

// Back/forward can bring a page back exactly as it was left: a button still
// saying "Logging in...", or a Dashboard after logging out. Start those fresh.
window.addEventListener("pageshow", e => {
  if (e.persisted) window.location.reload();
});

// Call it before the first await in a submit/click handler, so a double click
// can't send the request twice.
function setButtonLoading(button, loadingText) {
  if (!button || button.dataset.loading === "true") return;
  button.dataset.loading = "true";
  button.dataset.originalHtml = button.innerHTML;
  button.disabled = true;
  button.classList.add("btn-loading");
  button.innerHTML = `<span class="spinner spinner-sm" aria-hidden="true"></span>${loadingText}`;
}

function clearButtonLoading(button) {
  if (!button) return;
  button.disabled = false;
  button.classList.remove("btn-loading");
  if (button.dataset.originalHtml !== undefined) {
    button.innerHTML = button.dataset.originalHtml;
  }
  delete button.dataset.loading;
  delete button.dataset.originalHtml;
}
