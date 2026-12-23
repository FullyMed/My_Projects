// The admin panel's own scripts. main.js (button spinners, progress bar) runs on these pages too.
(function () {
  'use strict';

  /* ── Ask before deleting: <form data-confirm="Delete this?"> ──
     Runs before every other submit handler, so saying no leaves the button as it was. */
  document.addEventListener('submit', function (e) {
    const question = e.target.dataset.confirm;
    if (question && !window.confirm(question)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  /* ── After saving: read the message out ──────────────────────── */
  const message = document.querySelector('.content > .message');
  if (message) {
    message.tabIndex = -1;
    message.focus();
  }

  /* ── Phones: show the current page's link ─────────────────────
     Below 768px the sidebar is a row of links that scrolls sideways. */
  const nav = document.querySelector('.sidebar');
  const active = document.querySelector('.sidebar-nav a.active');
  if (nav && active && nav.scrollWidth > nav.clientWidth) {
    const left = active.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
    nav.scrollLeft = Math.max(0, left - (nav.clientWidth - active.offsetWidth) / 2);
  }

  /* ── Leaving a half-filled form: <form data-unsaved> ─────────── */
  document.querySelectorAll('form[data-unsaved]').forEach(function (form) {
    const read = function () { return new URLSearchParams(new FormData(form)).toString(); };
    const saved = read();
    let sending = false;
    form.addEventListener('submit', function () { sending = true; });
    window.addEventListener('beforeunload', function (e) {
      if (sending || (read() === saved && !form.hasAttribute('data-failed'))) return;
      e.preventDefault();
      e.returnValue = '';
    });
  });

  /* ── Photos that don't load ──────────────────────────────────── */
  document.querySelectorAll('img[data-check]').forEach(function (img) {
    function broken() {
      const note = document.createElement('span');
      note.className = 'photo-missing';
      note.textContent = img.dataset.check;
      img.replaceWith(note);
    }
    if (img.complete && img.naturalWidth === 0 && img.currentSrc) broken();
    else img.addEventListener('error', broken);
  });

  /* ── The CSV file picker ─────────────────────────────────────── */
  const input = document.getElementById('csv_file');
  if (input) {
    const zone = document.querySelector('.file-input-label');
    const name = document.getElementById('file-name');

    input.addEventListener('change', function () {
      const file = input.files[0];
      name.textContent = file ? 'Selected: ' + file.name : '';
      name.classList.toggle('visible', !!file);
      zone.classList.toggle('active', !!file);
    });
    // The real input lies over the drop zone, so the browser handles the drop itself.
    input.addEventListener('dragenter', function () { zone.classList.add('active'); });
    ['dragleave', 'drop'].forEach(function (type) {
      input.addEventListener(type, function () { zone.classList.toggle('active', input.files.length > 0); });
    });
  }
})();
