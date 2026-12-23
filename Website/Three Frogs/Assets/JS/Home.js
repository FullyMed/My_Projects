// =====================================================================
// Home page (index.html): the pinned "Three Frogs" story, the headline's
// tile drop, the magnetic "Book a table" button, and the decision whether to
// load the 3D table (Hero3D.js) at all.
//
// It loads in <head> so the "js" class is on <html> before the first paint:
// without JavaScript the story panels simply flow down the page, and with it
// they're pinned and swap as you scroll. Everything else waits for
// DOMContentLoaded.
// =====================================================================
(function () {
  "use strict";

  document.documentElement.classList.add("js");

  const scriptUrl = document.currentScript ? document.currentScript.src : "";
  const version = scriptUrl.includes("?") ? scriptUrl.slice(scriptUrl.indexOf("?")) : "";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

  document.addEventListener("DOMContentLoaded", () => {
    splitIntoTiles();
    setUpStory();
    setUpMagnetic();
    setUpReveals();
    if (typeof BOARDGAMES === "undefined") return; // Games.js failed to load
    document.querySelectorAll("[data-game-count]").forEach(el => { el.textContent = BOARDGAMES.length; });
    // Logged in or not: the picker and the shelf offer different next steps
    const session = typeof fetchSession === "function"
      ? fetchSession().then(data => Boolean(data && data.loggedIn)).catch(() => false)
      : Promise.resolve(false);
    setUpPicker(session);
    setUpShelf(session);
  });

  // ── "Three" and "Frogs" drop in letter by letter, like tiles on a table.
  // The words are aria-hidden; the <h1> carries the name once for screen
  // readers, so splitting into letters doesn't make them read it letter by letter.
  function splitIntoTiles() {
    let i = 0;
    document.querySelectorAll(".split-word").forEach(word => {
      const text = word.textContent.trim();
      word.textContent = "";
      for (const ch of text) {
        const tile = document.createElement("span");
        tile.className = "tile";
        tile.style.setProperty("--i", i++);
        tile.textContent = ch;
        word.appendChild(tile);
      }
    });
  }

  // ── The pinned story: three panels swap while the stage stays put ──
  function setUpStory() {
    const story = document.getElementById("story");
    if (!story) return;
    const panels = Array.from(story.querySelectorAll(".story-panel"));
    let progress = 0;
    let active = -1;
    let queued = false;

    const travel = () => Math.max(1, story.offsetHeight - window.innerHeight);

    function read() {
      queued = false;
      const top = story.getBoundingClientRect().top;
      progress = Math.min(1, Math.max(0, -top / travel()));
      const index = Math.min(panels.length - 1, Math.floor(progress * panels.length));
      if (index !== active) {
        panels.forEach((panel, i) => panel.classList.toggle("is-active", i === index));
        active = index;
      }
    }

    window.addEventListener("scroll", () => {
      if (!queued) { queued = true; requestAnimationFrame(read); }
    }, { passive: true });
    window.addEventListener("resize", read);
    read();

    // A keyboard user tabbing into a panel that isn't showing yet: scroll the
    // story to that panel, so what has focus is also what's on screen.
    panels.forEach((panel, i) => {
      panel.addEventListener("focusin", () => {
        if (i === active) return;
        const storyTop = window.scrollY + story.getBoundingClientRect().top;
        window.scrollTo({
          top: storyTop + travel() * ((i + 0.5) / panels.length),
          behavior: reduceMotion.matches ? "auto" : "smooth",
        });
      });
    });

    start3D(story, () => progress);
  }

  // ── The 3D table. The still picture stays when any of these is true:
  // reduced motion, Save-Data, no WebGL, or the module fails to load.
  function start3D(story, getProgress) {
    const canvas = story.querySelector(".story-canvas");
    if (!canvas || !scriptUrl) return;
    const connection = navigator.connection;
    if (reduceMotion.matches || (connection && connection.saveData) || !webglWorks()) return;

    // Phones and small machines get the lighter scene: no shadows, no
    // reflections, fewer polygons, lower resolution.
    const lite = window.matchMedia("(pointer: coarse)").matches
      || (navigator.deviceMemory && navigator.deviceMemory <= 4)
      || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

    const go = () => {
      import(new URL("Hero3D.js" + version, scriptUrl).href)
        .then(module => module.startStory({
          canvas,
          getProgress,
          getFrame: () => freeArea(story, canvas),
          lite: Boolean(lite),
          onReady: () => story.classList.add("is-3d"),
          onFail: () => story.classList.remove("is-3d"),
        }))
        .catch(err => console.error("The 3D table couldn't load:", err));
    };
    // After the page itself has loaded, so the 3D never slows the first paint
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
  }

  // The part of the stage the table may use, in pixels from the canvas's
  // top-left corner: clear of the navbar, "Three", "Frogs" and the story text.
  // Wide screens put the table beside the text; tall ones put it above.
  function freeArea(story, canvas) {
    const stage = canvas.getBoundingClientRect();
    const nav = document.querySelector(".navbar").getBoundingClientRect();
    const three = story.querySelector(".split-word--first").getBoundingClientRect();
    const frogs = story.querySelector(".split-word--second").getBoundingClientRect();
    const text = story.querySelector(".story-panels").getBoundingClientRect();
    const gap = Math.max(12, stage.width * 0.015);
    const margin = parseFloat(getComputedStyle(story).getPropertyValue("--margin")) || 16;
    let area;
    if (stage.width / stage.height >= 1.1) {
      area = { left: text.right + gap * 2, right: stage.right - margin, top: nav.bottom + gap / 2, bottom: frogs.top - gap };
      if (three.right > area.left) area.top = Math.max(area.top, three.bottom + gap);
    } else {
      area = { left: stage.left + margin, right: stage.right - margin, top: Math.max(nav.bottom, three.bottom) + gap / 2, bottom: text.top - gap };
    }
    // Too little room to show the table clear of the text: leave it out
    // rather than draw it under the words.
    story.classList.toggle("is-cramped", area.bottom - area.top < 130 || area.right - area.left < 160);
    return {
      left: area.left - stage.left,
      right: area.right - stage.left,
      top: area.top - stage.top,
      bottom: area.bottom - stage.top,
    };
  }

  function webglWorks() {
    try {
      const test = document.createElement("canvas");
      return Boolean(window.WebGLRenderingContext && (test.getContext("webgl2") || test.getContext("webgl")));
    } catch (err) {
      return false;
    }
  }

  // ── Magnetic buttons: they lean towards a mouse that comes near.
  // Mouse and trackpad only, and never with reduced motion. Uses the
  // `translate` property so the :active scale on `transform` still works.
  function setUpMagnetic() {
    if (!finePointer.matches || reduceMotion.matches) return;
    document.querySelectorAll(".magnetic").forEach(button => {
      const label = button.querySelector(".btn-label");
      const reach = 70;
      const max = 14;
      let x = 0, y = 0, vx = 0, vy = 0, tx = 0, ty = 0;
      let raf = 0, last = 0;

      function step(now) {
        const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.016);
        last = now;
        vx += ((tx - x) * 220 - vx * 20) * dt;
        vy += ((ty - y) * 220 - vy * 20) * dt;
        x += vx * dt;
        y += vy * dt;
        button.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
        if (label) label.style.translate = `${(x * 0.35).toFixed(2)}px ${(y * 0.35).toFixed(2)}px`;
        const settled = Math.abs(tx - x) < 0.05 && Math.abs(ty - y) < 0.05 && Math.abs(vx) < 0.05 && Math.abs(vy) < 0.05;
        if (settled) { raf = 0; return; }
        raf = requestAnimationFrame(step);
      }
      function kick() {
        if (!raf) { last = 0; raf = requestAnimationFrame(step); }
      }

      window.addEventListener("pointermove", e => {
        if (e.pointerType === "touch") return;
        const box = button.getBoundingClientRect();
        const dx = e.clientX - (box.left + box.width / 2 - x);
        const dy = e.clientY - (box.top + box.height / 2 - y);
        const near = Math.abs(dx) < box.width / 2 + reach && Math.abs(dy) < box.height / 2 + reach;
        const nextX = near ? Math.max(-max, Math.min(max, dx * 0.22)) : 0;
        const nextY = near ? Math.max(-max, Math.min(max, dy * 0.3)) : 0;
        if (nextX !== tx || nextY !== ty) { tx = nextX; ty = nextY; kick(); }
      }, { passive: true });
      document.documentElement.addEventListener("pointerleave", () => { tx = 0; ty = 0; kick(); });
    });
  }

  // ── Sections below the story rise in once as they come into view.
  // Content is never left hidden: without IntersectionObserver (or with
  // reduced motion) every section is shown straight away.
  function setUpReveals() {
    const sections = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window) || reduceMotion.matches) {
      sections.forEach(el => el.classList.add("is-in"));
      return;
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -12% 0px" });
    sections.forEach(el => observer.observe(el));
  }

  // A fresh random order each time (Fisher–Yates), on a copy
  function shuffled(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // ── The game picker. Players and time are real radio buttons, so arrow
  // keys move between them. Three matching games are dealt onto the table;
  // "Deal three more" goes on through the matches in a random order.
  function setUpPicker(session) {
    const picker = document.getElementById("picker");
    const form = document.getElementById("pickerForm");
    const table = document.getElementById("pickerTable");
    const count = document.getElementById("pickerCount");
    const deal = document.getElementById("pickerDeal");
    const book = document.getElementById("pickerBook");
    if (!picker || !form || !table) return;

    let matches = [];
    let dealt = 0;
    let loggedIn = false;

    function choice() {
      const players = Number(form.elements.players.value) || 4;
      const time = form.elements.time.value || "hour";
      return { players, time };
    }

    function dealCards() {
      const hand = matches.slice(dealt, dealt + 3);
      dealt += hand.length;
      table.innerHTML = hand.map((game, i) => `
        <article class="dealt" style="--i:${i}">
          <div class="dealt-cover"><img src="${escapeHtml(game.image)}" alt="" decoding="async" /></div>
          <h3>${escapeHtml(game.name)}</h3>
          <p class="dealt-facts">${escapeHtml(game.players)} players · ${escapeHtml(game.duration)}</p>
          <p>${escapeHtml(game.description)}</p>
        </article>`).join("");
      if (deal) {
        deal.hidden = matches.length <= 3;
        deal.textContent = dealt >= matches.length ? "Start again" : "Deal three more";
      }
    }

    function update() {
      const { players, time } = choice();
      const length = GAME_TIMES[time];
      picker.dataset.time = time;
      matches = shuffled(BOARDGAMES.filter(game => gameFitsPlayers(game, players) && length.fits(gameMinutes(game))));
      dealt = 0;
      if (book) {
        book.href = `Booking.html?people=${players}`;
        const label = book.querySelector(".btn-label") || book;
        label.textContent = `Book a table for ${players}`;
      }
      if (matches.length === 0) {
        table.innerHTML = `<p class="picker-fallback">None of our games fit that. Try another length.</p>`;
        if (deal) deal.hidden = true;
      } else {
        dealCards();
      }
      writeCount(players, time);
    }

    function writeCount(players, time) {
      if (!count) return;
      const fits = matches.length === 1 ? "1 of our games fits" : `${matches.length} of our games fit`;
      const link = `Collection.html?players=${players}&time=${time}`;
      count.innerHTML = loggedIn
        ? `${fits}. <a href="${link}">See them all in the collection</a>.`
        : `${fits}. <a href="Login.html?next=${encodeURIComponent(link)}">Log in</a> to see all of them.`;
    }

    form.addEventListener("change", update);
    form.addEventListener("submit", e => e.preventDefault());
    if (deal) {
      deal.addEventListener("click", () => {
        if (dealt >= matches.length) dealt = 0;
        dealCards();
      });
    }
    update();
    session.then(isIn => {
      loggedIn = isIn;
      const { players, time } = choice();
      writeCount(players, time);
    });
  }

  // ── The shelf: 16 random covers, and the right next step for who's here
  function setUpShelf(session) {
    const row = document.getElementById("shelfRow");
    const actions = document.getElementById("shelfActions");
    if (row) {
      row.innerHTML = shuffled(BOARDGAMES).slice(0, 16).map(game => `
        <figure class="shelf-box">
          <img src="${escapeHtml(game.image)}" alt="" loading="lazy" decoding="async" />
          <figcaption>${escapeHtml(game.name)}</figcaption>
        </figure>`).join("");
    }
    session.then(isIn => {
      if (!isIn || !actions) return;
      actions.innerHTML = `<a href="Collection.html" class="btn btn-primary">See all ${BOARDGAMES.length} games</a>`;
    });
  }
})();
