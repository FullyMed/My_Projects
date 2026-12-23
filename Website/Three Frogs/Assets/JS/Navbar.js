// ================================
// Dynamic Navbar + Hamburger Toggle
// ================================

// "Log out" in the navbar and on the Dashboard
async function logOut(button) {
  button.disabled = true;
  try {
    const result = await callServer("logout");
    if (result.success) {
      redirectWithMessage("Login.html", "logged_out");
      return;
    }
    showToast(result.error || "We couldn't log you out. Please try again.", "error");
  } catch (err) {
    console.error("Logout error:", err);
    showToast("We couldn't reach the server. Please try again in a moment.", "error");
  }
  button.disabled = false;
}

document.addEventListener("DOMContentLoaded", () => {
  const navLinks = document.getElementById("navLinks");
  const navToggle = document.getElementById("navToggle");
  const scrollBtn = document.getElementById("scrollTopBtn");

  if (!navLinks) {
    console.error("navLinks element not found");
    return;
  }

  // "Skip to content": the first Tab stop on every page. It jumps to <main>.
  const skipLink = document.createElement("a");
  const main = document.querySelector("main");
  if (main) main.id ||= "main";
  skipLink.href = "#main";
  skipLink.className = "skip-link";
  skipLink.textContent = "Skip to content";
  skipLink.addEventListener("click", e => {
    e.preventDefault();
    if (!main) return;
    main.setAttribute("tabindex", "-1");
    main.focus();
  });
  document.body.prepend(skipLink);

  // Footer: "© 2025–<current year>" (the HTML ships a static fallback)
  const thisYear = new Date().getFullYear();
  document.querySelectorAll(".copyright-years").forEach(el => {
    el.textContent = thisYear > 2025 ? `2025–${thisYear}` : "2025";
  });

  // The page itself has the links everyone gets (Home, Booking, About). What
  // comes after them depends on who's here.
  const pending = document.createElement("li");
  pending.className = "nav-loading";
  pending.setAttribute("aria-hidden", "true");
  pending.innerHTML = `<span class="spinner spinner-sm"></span>`;
  navLinks.append(pending);

  const LOGGED_OUT = `
    <li><a href="Login.html">Log in</a></li>
    <li><a href="Signup.html">Sign up</a></li>`;

  function showAccount(html) {
    pending.remove();
    navLinks.insertAdjacentHTML("beforeend", html);
    // Mark the link for the page you're on
    const here = window.location.pathname.split("/").pop() || "index.html";
    navLinks.querySelector(`a[href="${CSS.escape(here)}"]`)?.setAttribute("aria-current", "page");
  }

  fetchSession()
    .then(({ loggedIn, user }) => {
      if (!loggedIn) return showAccount(LOGGED_OUT);
      showAccount(`
        ${user.isStaff ? `<li><a href="Staff.html">Staff</a></li>` : ""}
        <li><a href="Dashboard.html" class="nav-account"><img class="nav-avatar" src="${escapeHtml(user.avatar)}" alt="" width="26" height="26" /><span class="nav-name">${escapeHtml(user.name)}</span></a></li>
        <li><button type="button" class="logout-link">Log out</button></li>`);
      navLinks.querySelector(".logout-link").addEventListener("click", e => logOut(e.currentTarget));
    })
    .catch(err => {
      console.error("Error checking session:", err);
      showAccount(LOGGED_OUT);
    });

  // Close mobile nav when a link is tapped
  navLinks.addEventListener("click", e => {
    if (e.target.closest("a, button")) closeMobileNav();
  });

  // ── Hamburger toggle ──
  function openMobileNav() {
    navLinks.classList.add("nav-open");
    navToggle?.setAttribute("aria-expanded", "true");
    navToggle?.setAttribute("aria-label", "Close navigation menu");
  }

  function closeMobileNav() {
    navLinks.classList.remove("nav-open");
    navToggle?.setAttribute("aria-expanded", "false");
    navToggle?.setAttribute("aria-label", "Open navigation menu");
  }

  if (navToggle) {
    navToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.contains("nav-open");
      isOpen ? closeMobileNav() : openMobileNav();
    });
  }

  // Close nav when tapping outside
  document.addEventListener("click", e => {
    if (
      navLinks.classList.contains("nav-open") &&
      !navLinks.contains(e.target) &&
      !navToggle?.contains(e.target)
    ) {
      closeMobileNav();
    }
  });

  // Close nav on Escape key
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && navLinks.classList.contains("nav-open")) {
      closeMobileNav();
      navToggle?.focus();
    }
  });

  // ── Scroll-to-top button ──
  if (scrollBtn) {
    window.addEventListener("scroll", () => {
      scrollBtn.classList.toggle("is-shown", window.scrollY > 300);
    }, { passive: true });

    scrollBtn.addEventListener("click", () => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    });
  }
});
