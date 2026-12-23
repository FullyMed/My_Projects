// ===============================
// JS for Collection.html
// ===============================
// The game list itself is in Games.js, which loads first. This page needs a
// login: logged-out visitors go to Login and come back here afterwards.
// Filters: search, category, players and time. They're kept in the address bar
// (?q=ticket&players=4&time=hour), so a refresh, a shared link and the home
// page picker all land on the same list.
document.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("boardgame-list");
  const searchInput = document.getElementById("searchInput");
  const categoryFilter = document.getElementById("categoryFilter");
  const playersFilter = document.getElementById("playersFilter");
  const timeFilter = document.getElementById("timeFilter");
  const resultCount = document.getElementById("resultCount");
  const clearButton = document.getElementById("clearFilters");

  const boardgames = [...BOARDGAMES].sort((a, b) => a.name.localeCompare(b.name));

  // Show the loading state until we know who's here, never the open list
  container.innerHTML = `<div class="loading-state"><span class="spinner" aria-hidden="true"></span>Loading the collection…</div>`;

  // Each filter and its name in the address bar
  const fields = { q: searchInput, category: categoryFilter, players: playersFilter, time: timeFilter };

  const params = new URLSearchParams(window.location.search);
  Object.entries(fields).forEach(([key, field]) => {
    const value = params.get(key) || "";
    // A menu only takes a choice it has
    if (field.tagName !== "SELECT" || [...field.options].some(option => option.value === value)) field.value = value;
  });

  function writeAddress() {
    const chosen = new URLSearchParams();
    Object.entries(fields).forEach(([key, field]) => { if (field.value.trim()) chosen.set(key, field.value.trim()); });
    const query = chosen.toString();
    history.replaceState(null, "", "Collection.html" + (query ? `?${query}` : ""));
  }

  function letterOf(game) {
    const first = (game.name[0] || "#").toUpperCase();
    return /[A-Z]/.test(first) ? first : "#";
  }

  function groupByLetter(games) {
    const grouped = {};
    games.forEach(game => {
      const letter = letterOf(game);
      (grouped[letter] = grouped[letter] || []).push(game);
    });
    return grouped;
  }

  // Letters with no games right now aren't links (no href, so Tab skips them)
  function updateAlphabetNav(letters) {
    document.querySelectorAll(".alphabet-nav a").forEach(a => {
      const letter = a.textContent.trim();
      if (letters.includes(letter)) a.setAttribute("href", `#letter-${letter}`);
      else a.removeAttribute("href");
    });
  }

  function cardHtml(game) {
    return `
      <article class="game-card">
        <div class="game-cover"><img src="${escapeHtml(game.image)}" alt="" loading="lazy" decoding="async" /></div>
        <div class="game-info">
          <h3>${escapeHtml(game.name)}</h3>
          <p class="game-facts">${escapeHtml(game.players)} players · ${escapeHtml(game.duration)} · ${escapeHtml(game.category)}</p>
          <p>${escapeHtml(game.description)}</p>
          <ul class="tags">${game.tags.map(tag => `<li>${escapeHtml(tag)}</li>`).join("")}</ul>
        </div>
      </article>`;
  }

  function render(games) {
    const grouped = groupByLetter(games);
    const letters = Object.keys(grouped).sort();
    updateAlphabetNav(letters);
    resultCount.textContent = games.length === boardgames.length
      ? `All ${boardgames.length} games`
      : games.length === 1 ? "1 game fits" : `${games.length} games fit`;
    if (games.length === 0) {
      container.innerHTML = `<p class="empty-note">No games fit all of that. Try fewer filters.</p>`;
      return;
    }
    container.innerHTML = letters.map(letter => `
      <section id="letter-${letter}" class="letter-group" aria-labelledby="letter-heading-${letter}">
        <h2 class="letter-heading" id="letter-heading-${letter}">${letter}</h2>
        <div class="game-grid">${grouped[letter].map(cardHtml).join("")}</div>
      </section>`).join("");
  }

  function filtered() {
    const count = Number(playersFilter.value);
    const length = GAME_TIMES[timeFilter.value];
    return boardgames.filter(game =>
      gameMatchesSearch(game, searchInput.value)
      && (!categoryFilter.value || game.category === categoryFilter.value)
      && (!count || gameFitsPlayers(game, count))
      && (!length || length.fits(gameMinutes(game))));
  }

  function update() {
    render(filtered());
    clearButton.hidden = !Object.values(fields).some(field => field.value.trim());
  }

  // Typing redraws up to 218 cards and changes the address, so wait for a pause
  let pause = 0;
  function onType() {
    clearTimeout(pause);
    pause = setTimeout(() => { update(); writeAddress(); }, 150);
  }

  const loginNext = () => currentPage() || "Collection.html";

  fetchSession()
    .then(data => {
      if (!data.loggedIn) {
        redirectWithMessage("Login.html", "login_required", loginNext());
        return;
      }
      update();
      searchInput.addEventListener("input", onType);
      [categoryFilter, playersFilter, timeFilter].forEach(menu => {
        menu.addEventListener("change", () => { update(); writeAddress(); });
      });
      clearButton.addEventListener("click", () => {
        clearTimeout(pause);
        Object.values(fields).forEach(field => { field.value = ""; });
        update();
        writeAddress();
        searchInput.focus();
      });
    })
    .catch(err => {
      console.error("Couldn't check the login on Collection.html:", err);
      container.innerHTML = `<p class="empty-note">We couldn't reach the server. Please refresh the page in a moment.</p>`;
    });
});
