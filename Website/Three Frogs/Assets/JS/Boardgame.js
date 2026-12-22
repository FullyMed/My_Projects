// ===============================
// JS for Collection.html
// ===============================
// The game list itself is in Games.js, which loads first. This page needs a
// login: logged-out visitors go to Login and come back here afterwards.
// Filters: search, category, players and time. Players and time can come in
// from the home page picker as ?players=4&time=hour.
document.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("boardgame-list");
  const searchInput = document.getElementById("searchInput");
  const categoryFilter = document.getElementById("categoryFilter");
  const playersFilter = document.getElementById("playersFilter");
  const timeFilter = document.getElementById("timeFilter");
  const resultCount = document.getElementById("resultCount");
  const clearButton = document.getElementById("clearFilters");
  if (!container) return;

  const boardgames = [...BOARDGAMES].sort((a, b) => a.name.localeCompare(b.name));

  // Show the loading state until we know who's here, never the open list
  container.innerHTML = `<div class="loading-state"><span class="spinner" aria-hidden="true"></span>Loading the collection…</div>`;

  // Filters that arrive in the address bar from the home page picker
  const params = new URLSearchParams(window.location.search);
  const players = params.get("players");
  const time = params.get("time");
  if (playersFilter && /^[1-8]$/.test(players || "")) playersFilter.value = players;
  if (timeFilter && time && Object.prototype.hasOwnProperty.call(GAME_TIMES, time)) timeFilter.value = time;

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
    if (resultCount) {
      resultCount.textContent = games.length === boardgames.length
        ? `All ${boardgames.length} games`
        : games.length === 1 ? "1 game fits" : `${games.length} games fit`;
    }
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
    const keyword = searchInput ? searchInput.value : "";
    const category = categoryFilter ? categoryFilter.value : "";
    const count = playersFilter && playersFilter.value ? Number(playersFilter.value) : 0;
    const length = timeFilter && timeFilter.value ? GAME_TIMES[timeFilter.value] : null;
    return boardgames.filter(game =>
      gameMatchesSearch(game, keyword)
      && (category === "" || game.category === category)
      && (!count || gameFitsPlayers(game, count))
      && (!length || length.fits(gameMinutes(game))));
  }

  function anyFilter() {
    return Boolean((searchInput && searchInput.value.trim()) || (categoryFilter && categoryFilter.value)
      || (playersFilter && playersFilter.value) || (timeFilter && timeFilter.value));
  }

  function update() {
    render(filtered());
    if (clearButton) clearButton.hidden = !anyFilter();
  }

  fetchSession()
    .then(data => {
      if (!data.loggedIn) {
        redirectWithMessage("Login.html", "login_required", "Collection.html");
        return;
      }
      update();
      [searchInput, categoryFilter, playersFilter, timeFilter].forEach(field => {
        if (field) field.addEventListener(field.tagName === "SELECT" ? "change" : "input", update);
      });
      if (clearButton) {
        clearButton.addEventListener("click", () => {
          [searchInput, categoryFilter, playersFilter, timeFilter].forEach(field => { if (field) field.value = ""; });
          history.replaceState(null, "", "Collection.html");
          update();
          if (searchInput) searchInput.focus();
        });
      }
    })
    .catch(err => {
      console.error("Couldn't check the login on Collection.html:", err);
      redirectWithMessage("Login.html", "session_error", "Collection.html");
    });
});
