import { translations } from "./i18n";
import { readStored } from "./storage";

// The product file is loaded before React starts, so a failure there can't use a React page.
// This turns the first-load spinner in index.html into a message with a retry button;
// otherwise the spinner would run forever.
export function showBootError() {
  const loader = document.getElementById("app-boot-loader");
  if (!loader) return;

  const isZh = readStored("px-lang") === "zh";
  const text = isZh ? translations.zh : translations.en;
  document.documentElement.lang = isZh ? "zh-Hant-TW" : "en";

  const box = document.createElement("div");
  box.className = "boot-error";
  box.setAttribute("role", "alert");

  const title = document.createElement("h1");
  title.textContent = text.loadErrorTitle;
  const body = document.createElement("p");
  body.textContent = text.loadErrorBody;
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = text.tryAgain;
  retry.addEventListener("click", () => window.location.reload());

  box.append(title, body, retry);
  loader.removeAttribute("aria-hidden");
  loader.replaceChildren(box);
}
