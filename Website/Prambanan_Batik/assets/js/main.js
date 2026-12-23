document.addEventListener('DOMContentLoaded', function () {
  initScrollReveal();
  initFilterForm();
  initImageLoading();
  initProductThumbs();
  initMagnifier();
  initFormLoadingStates();
  initNavProgressBar();
  window.pageReady = true;   // see JS_FLAG_SCRIPT in config.php
});
initPhotoMorph();

/* ── Scroll-reveal (IntersectionObserver) ───────────────────── */
function initScrollReveal() {
  if (!('IntersectionObserver' in window)) {
    // Fallback: make everything visible immediately
    document.querySelectorAll('.reveal, .product-card').forEach(function (el) {
      el.classList.add('is-visible');
    });
    return;
  }

  // Generic reveal elements
  const revealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach(function (el) {
    revealObserver.observe(el);
  });

  // Product cards, staggered within their grid
  const cardObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        const card = entry.target;
        const siblings = Array.from(card.parentElement.children);
        const index = siblings.indexOf(card);
        setTimeout(function () {
          card.classList.add('is-visible');
        }, Math.min(index * 70, 350));
        cardObserver.unobserve(card);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -20px 0px' });

  document.querySelectorAll('.product-card').forEach(function (card) {
    cardObserver.observe(card);
  });
}

/* ── Collection filters ─────────────────────────────────────────
   Picking from a menu with the mouse or a finger shows the result straight away. From the
   keyboard it doesn't: there each arrow key press already changes the menu, so the page would
   reload before the option you want. Enter or the Show button sends the form. */
function initFilterForm() {
  const form = document.querySelector('.filter-form');
  if (!form) return;

  form.querySelectorAll('select').forEach(function (select) {
    let byKeyboard = false;
    select.addEventListener('keydown', function () { byKeyboard = true; });
    select.addEventListener('pointerdown', function () { byKeyboard = false; });
    select.addEventListener('change', function () {
      if (byKeyboard) return;
      // requestSubmit() (unlike submit()) fires a real 'submit' event, so the progress bar runs.
      if (form.requestSubmit) form.requestSubmit();
      else form.submit();
    });
  });

  // Keep the address short: leave out what wasn't filled in.
  form.addEventListener('formdata', function (e) {
    Array.from(e.formData.entries()).forEach(function (pair) {
      if (pair[1] === '') e.formData.delete(pair[0]);
    });
  });

  // After Back, browsers put the last typed and picked values into the form while the page still
  // shows the old list. Go back to what the server rendered.
  window.addEventListener('pageshow', function (e) {
    const entry = performance.getEntriesByType('navigation')[0];
    if (e.persisted || (entry && entry.type === 'back_forward')) form.reset();
  });
}

/* ── From a card to its product page ───────────────────────────
   Gives the clicked card's photo the same view-transition-name as the product page's main photo
   (styles.css), so the browser morphs one into the other. Also on the way back. */
function initPhotoMorph() {
  if (!('onpageswap' in window) || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;

  function cardPhoto(url) {
    if (!url) return null;
    const target = new URL(url, location.href);
    if (!/\/product\.php$/.test(target.pathname)) return null;
    const link = Array.from(document.querySelectorAll('.product-card h3 a')).find(function (a) {
      return a.pathname === target.pathname && a.search === target.search;
    });
    const photo = link && link.closest('.product-card').querySelector('.product-image');
    if (!photo) return null;
    const box = photo.getBoundingClientRect();
    return box.bottom > 0 && box.top < window.innerHeight ? photo : null;
  }

  function morph(e, url) {
    const photo = e.viewTransition && cardPhoto(url);
    if (!photo) return;
    // A product page has its own main photo; only one element may carry the name.
    const main = document.querySelector('.product-image-section');
    if (main) main.style.viewTransitionName = 'none';
    photo.style.viewTransitionName = 'product-photo';
    e.viewTransition.finished.catch(function () {}).then(function () {
      photo.style.viewTransitionName = '';
      if (main) main.style.viewTransitionName = '';
    });
  }

  window.addEventListener('pageswap', function (e) {
    morph(e, e.activation && e.activation.entry && e.activation.entry.url);
  });
  window.addEventListener('pagereveal', function (e) {
    const from = window.navigation && navigation.activation && navigation.activation.from;
    if (e.viewTransition && !document.querySelector('.product-image-section')) morph(e, from && from.url);
  });
}

/* ── Product photos: a thumbnail swaps the main photo ───────────
   Without JS (or with Ctrl/Cmd-click) the link just opens the photo. */
function initProductThumbs() {
  const main = document.querySelector('.product-main-image');
  const links = document.querySelectorAll('.product-thumbs a');
  if (!main || !links.length) return;

  links.forEach(function (link) {
    const thumb = link.querySelector('img');
    thumb.addEventListener('error', function () { link.parentElement.hidden = true; });

    link.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (link.getAttribute('aria-current')) return;
      delete main.dataset.fellBack;
      main.classList.add('is-swapping');
      main.dispatchEvent(new CustomEvent('photo-change'));
      main.src = link.href;
      main.alt = thumb.alt;
      links.forEach(function (l) { l.removeAttribute('aria-current'); });
      link.setAttribute('aria-current', 'true');
    });
  });
}

/* ── Image loading skeleton (product thumbnails + detail image) ──── */
function initImageLoading() {
  document.querySelectorAll('.product-image img, .product-image-section img').forEach(function (img) {
    const container = img.closest('.product-image, .product-image-section');
    if (container) container.classList.add('is-img-loading');

    function markDone() {
      if (container) container.classList.remove('is-img-loading');
      img.classList.add('img-loaded');
      img.classList.remove('is-swapping');
    }

    // A dead external image URL swaps to the local placeholder (data-fallback) instead of
    // showing a broken-image icon. Only once, so a missing placeholder can't loop.
    function onError() {
      const fallback = img.dataset.fallback;
      if (fallback && !img.dataset.fellBack) {
        img.dataset.fellBack = '1';
        img.src = fallback;
        return;
      }
      markDone();
    }

    img.addEventListener('load', markDone);
    img.addEventListener('error', onError);

    // Already settled before this script ran (cached, or failed early).
    if (img.complete) {
      if (img.naturalWidth > 0) {
        markDone();
      } else {
        onError();
      }
    }
  });
}

/* ── Form submit: disable + spinner on the submit button ───────── */
function initFormLoadingStates() {
  document.querySelectorAll('form').forEach(function (form) {
    form.addEventListener('submit', function () {
      const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
      if (!submitBtn || submitBtn.disabled) return;

      // Defer disabling until after the browser has captured the submitted
      // form data, so the clicked button's name/value still gets sent.
      window.setTimeout(function () {
        submitBtn.classList.add('is-loading');
        submitBtn.disabled = true;
      }, 0);
    });
  });
}

/* ── Top-of-page navigation progress bar ─────────────────────────
   Every navigation here is a full page reload (no SPA router), so this
   is a simple nprogress-style bar: grow toward (not to) 100% on click/
   submit, then let the browser's own page load replace it. */
function initNavProgressBar() {
  const bar = document.createElement('div');
  bar.className = 'nav-progress-bar';
  document.body.appendChild(bar);

  let started = false;
  function start() {
    if (started) return;
    started = true;
    // Two rAF ticks so the browser paints the 0%→width transition
    // instead of collapsing it into a single instant jump.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        bar.classList.add('is-active');
      });
    });
  }

  document.addEventListener('click', function (e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented) return;

    const link = e.target.closest('a[href]');
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download')) return;

    const href = link.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^(mailto|tel|javascript):/i.test(href)) return;

    start();
  });

  document.addEventListener('submit', function (e) {
    if (!e.defaultPrevented) start();
  });

  // Restore the bar (and any submit buttons initFormLoadingStates() disabled) if the
  // page is reached via the back/forward cache, so the restored page is usable again.
  window.addEventListener('pageshow', function (e) {
    bar.classList.remove('is-active');
    started = false;
    if (e.persisted) {
      document.querySelectorAll('.is-loading').forEach(function (btn) {
        btn.classList.remove('is-loading');
        btn.disabled = false;
      });
    }
  });
}

/* ── Product photo magnifier ─────────────────────────────────
   Mouse: a round lens follows the pointer over the photo.
   Touch: tap to zoom in at that spot, drag to look around, tap again to zoom out.
   Keyboard: the "Zoom in" button, then the arrow keys to look around and Escape to stop.
   Nothing happens for the placeholder picture. */
function initMagnifier() {
  const box = document.querySelector('[data-magnifier]');
  const img = box && box.querySelector('.product-main-image');
  if (!box || !img) return;
  const bar = document.querySelector('.zoom-bar');
  const toggle = document.querySelector('.zoom-toggle');
  const ZOOM = 2.5;

  const lens = document.createElement('div');
  lens.className = 'magnifier-lens';
  lens.setAttribute('aria-hidden', 'true');
  box.appendChild(lens);

  let zoomed = false;
  let fx = 0.5;
  let fy = 0.5;

  function usable() {
    return img.naturalWidth > 0 && !img.dataset.fellBack;
  }
  function refresh() {
    const ok = usable();
    box.classList.toggle('can-zoom', ok);
    if (bar) bar.hidden = !ok;
    if (!ok) setZoom(false);
  }
  img.addEventListener('load', refresh);
  img.addEventListener('error', refresh);
  img.addEventListener('photo-change', function () { setZoom(false); });
  if (img.complete) refresh();

  function clampTo(v, min, max) { return Math.min(max, Math.max(min, v)); }

  function apply() {
    if (!zoomed) {
      img.style.transform = '';
      return;
    }
    const w = img.offsetWidth;
    const h = img.offsetHeight;
    fx = clampTo(fx, 0, 1);
    fy = clampTo(fy, 0, 1);
    const tx = clampTo(w / 2 - fx * w * ZOOM, w - w * ZOOM, 0);
    const ty = clampTo(h / 2 - fy * h * ZOOM, h - h * ZOOM, 0);
    img.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + ZOOM + ')';
  }

  function setZoom(on, x, y) {
    zoomed = on && usable();
    if (zoomed && x !== undefined) {
      fx = x;
      fy = y;
    }
    box.classList.toggle('is-zoomed', zoomed);
    box.classList.remove('is-lens');
    if (toggle) {
      toggle.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
      toggle.textContent = zoomed ? 'Zoom out' : 'Zoom in';
    }
    apply();
  }

  // Mouse: the lens.
  box.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || zoomed || !usable()) return;
    const r = img.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (x < 0 || y < 0 || x > r.width || y > r.height) {
      box.classList.remove('is-lens');
      return;
    }
    const size = lens.offsetWidth;
    lens.style.backgroundImage = 'url("' + (img.currentSrc || img.src).replace(/"/g, '%22') + '")';
    lens.style.backgroundSize = (r.width * ZOOM) + 'px ' + (r.height * ZOOM) + 'px';
    lens.style.backgroundPosition = (size / 2 - x * ZOOM) + 'px ' + (size / 2 - y * ZOOM) + 'px';
    lens.style.left = (x - size / 2) + 'px';
    lens.style.top = (y - size / 2) + 'px';
    box.classList.add('is-lens');
  });
  box.addEventListener('pointerleave', function () { box.classList.remove('is-lens'); });

  // Touch and pen: tap to zoom, drag to pan.
  let start = null;
  box.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' || !usable()) return;
    start = { x: e.clientX, y: e.clientY, fx: fx, fy: fy, moved: false };
    if (zoomed) {
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
    }
  });
  box.addEventListener('pointermove', function (e) {
    if (!start || e.pointerType === 'mouse') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) start.moved = true;
    if (zoomed && start.moved) {
      box.classList.add('is-panning');
      fx = start.fx - dx / (img.offsetWidth * ZOOM);
      fy = start.fy - dy / (img.offsetHeight * ZOOM);
      apply();
    }
  });
  function endTouch(e) {
    if (!start || e.pointerType === 'mouse') return;
    box.classList.remove('is-panning');
    if (!start.moved && e.type === 'pointerup') {
      const r = img.getBoundingClientRect();
      setZoom(!zoomed, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    }
    start = null;
  }
  box.addEventListener('pointerup', endTouch);
  box.addEventListener('pointercancel', endTouch);

  // Keyboard: the button and the arrow keys.
  if (toggle) {
    toggle.addEventListener('click', function () { setZoom(!zoomed, 0.5, 0.5); });
    toggle.addEventListener('keydown', function (e) {
      const step = 0.08;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (e.key === 'Escape' && zoomed) {
        setZoom(false);
        e.preventDefault();
      } else if (zoomed && moves[e.key]) {
        fx += moves[e.key][0];
        fy += moves[e.key][1];
        apply();
        e.preventDefault();
      }
    });
  }

  window.addEventListener('resize', apply);
}
