/* The home page's cloth story: plain cotton, a line of wax, the dye, the finished batik.
 *
 * - Scrolling through .story drives four values: reveal (the canting waxes the cloth row
 *   by row, one unbroken line), flood (the dye rises), waxOff (the wax boils off) and pull
 *   (the cloth lifts back so the motif picker has room).
 * - The cloth is drawn with plain WebGL (no library, so it stays light on phones). Its
 *   pattern comes from the same SVG shapes as the still picture (motifs.php -> #motif-data).
 * - Without WebGL, with reduced motion, or if the GPU context is lost, the still SVG cloth
 *   stays and fades between the same stages. Without JavaScript it shows plain cotton.
 * - Weak devices (phones, 4 cores or less, 4 GB or less, Save-Data) get a lighter cloth.
 * - Drawing stops while the story is off-screen or the tab is hidden.
 * - The motif picker works in every case: it sets html[data-motif] (the page's dye
 *   colours), the cloth's pattern, the still picture and the caption.
 */

const story = document.getElementById('story');

function initStory() {
  const root = document.documentElement;
  const stage = story.querySelector('.story-stage');
  const still = story.querySelector('.story-still');
  const canting = story.querySelector('.canting');
  const caption = story.querySelector('.story-caption');
  const captionName = caption ? caption.querySelector('[data-motif-name]') : null;
  const blocks = Array.from(story.querySelectorAll('.story-block[data-stage]'));
  const motifs = JSON.parse(document.getElementById('motif-data').textContent);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let motif = root.dataset.motif && motifs[root.dataset.motif] ? root.dataset.motif : 'parang';
  let anchors = null;
  let cloth = null;

  /* ── Scroll position -> story stage ───────────────────────── */
  function measure() {
    anchors = {};
    blocks.forEach(function (block) {
      anchors[block.dataset.stage] = block.getBoundingClientRect().top + window.scrollY;
    });
  }

  // 0 before the wax block, 1 when the dye block reaches the reading line,
  // 2 at the finished block, 3 at the motif picker.
  function stageValue() {
    if (!anchors) measure();
    const y = window.scrollY + window.innerHeight * 0.55;
    const points = [anchors.wax, anchors.dye, anchors.done, anchors.pick];
    if (y <= points[0]) return 0;
    for (let i = 0; i < points.length - 1; i++) {
      if (y < points[i + 1]) return i + (y - points[i]) / (points[i + 1] - points[i]);
    }
    return 3;
  }

  function stillStage(f) {
    if (f < 0.35) return 'plain';
    if (f < 1.35) return 'wax';
    if (f < 2.35) return 'dye';
    if (f < 2.75) return 'done';
    return 'pick';
  }

  function onScroll() {
    const f = stageValue();
    const name = stillStage(f);
    if (still.dataset.stage !== name) still.dataset.stage = name;
    if (caption) caption.classList.toggle('is-hidden', f > 2.6);
    if (cloth) cloth.setStage(f);
  }

  /* ── Motif picker ─────────────────────────────────────────── */
  const radios = Array.from(story.querySelectorAll('input[name="motif"]'));
  const panels = Array.from(story.querySelectorAll('[data-motif-panel]'));

  function showMotif(slug) {
    if (!motifs[slug]) return;
    motif = slug;
    root.dataset.motif = slug;
    panels.forEach(function (panel) { panel.hidden = panel.dataset.motifPanel !== slug; });
    still.querySelectorAll('[data-pattern]').forEach(function (el) {
      el.setAttribute('fill', 'url(#mp-' + slug + '-' + el.dataset.pattern + ')');
    });
    if (captionName) captionName.textContent = motifs[slug].name;
    if (cloth) cloth.setMotif(slug);
  }

  radios.forEach(function (radio) {
    radio.addEventListener('change', function () { if (radio.checked) showMotif(radio.value); });
  });
  const checked = radios.find(function (r) { return r.checked; });
  showMotif(checked ? checked.value : motif);

  /* ── Wiring ───────────────────────────────────────────────── */
  still.dataset.stage = 'plain';
  window.addEventListener('scroll', onScroll, { passive: true });
  let resizeTimer = 0;
  function onResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      measure();
      if (cloth) cloth.resize();
      onScroll();
    }, 120);
  }
  window.addEventListener('resize', onResize);
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(story);
  window.addEventListener('load', onResize);
  measure();
  onScroll();

  function startCloth() {
    if (cloth || reduceMotion.matches) return;
    cloth = createCloth({ stage: stage, canting: canting, motifs: motifs, motif: motif, story: story });
    if (!cloth) return;
    cloth.setStage(stageValue());
    cloth.onFail = function () {
      cloth = null;
      stage.classList.remove('is-live');
      canting.classList.remove('is-drawing');
    };
  }

  function onMotionChange() {
    if (reduceMotion.matches && cloth) {
      cloth.destroy();
      cloth = null;
    } else if (!reduceMotion.matches) {
      startCloth();
    }
  }
  // Safari 13 and older only know addListener().
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onMotionChange);
  else reduceMotion.addListener(onMotionChange);

  startCloth();
}

/* ══ The WebGL cloth ═══════════════════════════════════════════════ */

const VERTEX = `
attribute vec2 aPos;
uniform mat4 uProj;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform vec2 uSize;
uniform float uTime;
uniform float uWave;
uniform float uPull;
uniform vec3 uPointer;
varying vec2 vUv;
varying vec2 vWorld;
varying vec3 vNormal;

vec2 uvOf(vec2 p) { return vec2(p.x / uSize.x + 0.5, 0.5 - p.y / uSize.y); }

float lift(vec2 p) {
  vec2 uv = uvOf(p);
  float z = sin(p.x * 2.1 + uTime * 0.6) * 0.5 + sin(p.y * 2.7 - uTime * 0.45 + p.x * 0.8) * 0.5;
  z *= uWave;
  z += uPull * (sin(uv.x * 3.14159) * 0.12 - (uv.y - 0.5) * (uv.y - 0.5) * 0.4);
  float d = distance(p, uPointer.xy);
  z += uPointer.z * exp(-d * d * 7.0) * sin(d * 20.0 - uTime * 5.0) * 0.03;
  return z;
}

void main() {
  vec2 p = aPos * uSize;
  float e = 0.02;
  float z = lift(p);
  float zx = lift(p + vec2(e, 0.0));
  float zy = lift(p + vec2(0.0, e));
  vNormal = uNormalMat * normalize(vec3(-(zx - z) / e, -(zy - z) / e, 1.0));
  vUv = uvOf(p);
  vWorld = vec2(p.x, -p.y);
  gl_Position = uProj * uModel * vec4(p, z, 1.0);
}
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uPat;
uniform sampler2D uPatPrev;
uniform vec2 uTile;
uniform vec2 uTilePrev;
uniform float uMix;
uniform float uReveal;
uniform float uFlood;
uniform float uWaxOff;
uniform float uTime;
uniform vec3 uCotton;
uniform vec3 uWax;
uniform vec3 uGlow;
uniform vec3 uDye;
varying vec2 vUv;
varying vec2 vWorld;
varying vec3 vNormal;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  float cov = mix(texture2D(uPatPrev, vWorld / uTilePrev).a, texture2D(uPat, vWorld / uTile).a, uMix);

  // The canting waxes the cloth in rows, one unbroken line: row 0 right to left, row 1 left
  // to right, and so on. Everything the tip has passed is waxed.
  float rows = 7.0;
  float rowPos = uReveal * rows;
  float r = floor(rowPos);
  float fx = rowPos - r;
  float rtl = 1.0 - mod(r, 2.0);
  float tipX = mix(fx, 1.0 - fx, rtl);
  // The rows run over the part of the cloth that's on screen at the start (it's oversized).
  vec2 rv = (vUv - vec2(0.07, 0.075)) / vec2(0.86, 0.85);
  // The off-screen margins belong to the first and last rows.
  float fr = clamp(floor(rv.y * rows), 0.0, rows - 1.0);
  float inRow = mix(step(rv.x, tipX), step(tipX, rv.x), rtl);
  float revealed = uReveal > 0.997 ? 1.0 : (fr < r ? 1.0 : (fr > r ? 0.0 : inRow));
  float behind = max(mix(tipX - rv.x, rv.x - tipX, rtl), 0.0);
  float fresh = fr == r ? exp(-behind * 16.0) * inRow : 0.0;
  float waxed = cov * revealed;

  // The dye rises from the bottom with an uneven edge. Wax keeps it out.
  float y = 1.0 - vUv.y;
  float level = uFlood * 1.45 - 0.28;
  float n = noise(vUv * vec2(7.0, 4.0) + uTime * 0.03) * 0.16 + noise(vUv * 25.0) * 0.04;
  float edge = y + n - 0.1;
  float dyed = 1.0 - smoothstep(level - 0.012, level + 0.012, edge);
  vec3 dye = uDye * (0.93 + 0.1 * noise(vUv * 14.0));

  vec3 col = mix(uCotton, dye, dyed * (1.0 - waxed));
  // Slub: cotton yarn is uneven, so plain cloth shows faint streaks along the weft.
  // Low frequency on purpose; a fine weave texture shimmers (moire) when the cloth moves.
  col *= 1.0 - 0.025 * noise(vec2(vUv.x * 6.0, vUv.y * 140.0)) * (1.0 - waxed);
  col = mix(col, uWax, waxed * (1.0 - uWaxOff) * 0.62);
  col = mix(col, uGlow, cov * fresh * 0.9);
  col *= 0.94 + 0.06 * smoothstep(0.0, 0.02, abs(edge - level));

  vec3 L = normalize(vec3(-0.4, 0.6, 1.0));
  col *= 1.0 + 0.45 * (dot(normalize(vNormal), L) - 0.8137);
  col *= 0.86 + 0.14 * smoothstep(0.0, 0.004, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  gl_FragColor = vec4(col, 1.0);
}
`;

function createCloth(opts) {
  const stage = opts.stage;
  const canting = opts.canting;
  const motifs = opts.motifs;

  const conn = navigator.connection || {};
  const light = (navigator.hardwareConcurrency || 8) <= 4
    || (navigator.deviceMemory || 8) <= 4
    || conn.saveData === true
    || Math.min(window.screen.width, window.screen.height) < 600;

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: !light,
    premultipliedAlpha: true,
    powerPreference: light ? 'low-power' : 'default',
  });
  if (!gl) return null;

  const program = buildProgram(gl, VERTEX, FRAGMENT);
  if (!program) return null;

  stage.insertBefore(canvas, stage.firstChild);

  /* Geometry: a grid in [-0.5, 0.5]. */
  const segX = light ? 48 : 128;
  const segY = light ? 32 : 80;
  const verts = new Float32Array((segX + 1) * (segY + 1) * 2);
  let k = 0;
  for (let j = 0; j <= segY; j++) {
    for (let i = 0; i <= segX; i++) {
      verts[k++] = i / segX - 0.5;
      verts[k++] = j / segY - 0.5;
    }
  }
  const index = new Uint16Array(segX * segY * 6);
  k = 0;
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segX; i++) {
      const a = j * (segX + 1) + i;
      const b = a + 1;
      const c = a + segX + 1;
      const d = c + 1;
      index[k++] = a; index[k++] = b; index[k++] = c;
      index[k++] = b; index[k++] = d; index[k++] = c;
    }
  }
  gl.useProgram(program);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = {};
  ['uProj', 'uModel', 'uNormalMat', 'uSize', 'uTime', 'uWave', 'uPull', 'uPointer', 'uPat', 'uPatPrev',
    'uTile', 'uTilePrev', 'uMix', 'uReveal', 'uFlood', 'uWaxOff', 'uCotton', 'uWax', 'uGlow', 'uDye']
    .forEach(function (name) { u[name] = gl.getUniformLocation(program, name); });

  gl.uniform3fv(u.uCotton, hex('#efece4'));
  gl.uniform3fv(u.uWax, hex('#d9a441'));
  gl.uniform3fv(u.uGlow, hex('#ffd27a'));
  gl.uniform1i(u.uPat, 0);
  gl.uniform1i(u.uPatPrev, 1);
  gl.clearColor(0, 0, 0, 0);

  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  /* Pattern textures, painted from the motif shapes with Path2D, one per motif. */
  const textures = {};
  function texture(slug) {
    if (textures[slug]) return textures[slug];
    const m = motifs[slug];
    const size = light ? 512 : 1024;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const sx = size / m.tile[0];
    const sy = size / m.tile[1];
    for (let ix = -1; ix <= 1; ix++) {
      for (let iy = -1; iy <= 1; iy++) {
        ctx.setTransform(sx, 0, 0, sy, ix * size, iy * size);
        m.shapes.forEach(function (s) {
          const path = new Path2D(s.d);
          if (s.w) {
            ctx.lineWidth = s.w;
            ctx.stroke(path);
          } else {
            ctx.fill(path, s.evenodd ? 'evenodd' : 'nonzero');
          }
        });
      }
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.generateMipmap(gl.TEXTURE_2D);
    textures[slug] = { tex: tex, tile: m.tile };
    return textures[slug];
  }

  /* State. Targets come from scrolling; shown values ease toward them. */
  const state = {
    f: 0,
    reveal: 0, flood: 0, waxOff: 0, pull: 0,
    intro: 0,
    pointer: [0, 0], pointerTarget: [0, 0], strength: 0, strengthTarget: 0,
    dye: hex(motifs[opts.motif].dye), dyeTarget: hex(motifs[opts.motif].dye),
    current: opts.motif, prev: opts.motif, mix: 1,
  };
  const FOV = 35 * Math.PI / 180;
  const DIST = 3;
  const halfH = DIST * Math.tan(FOV / 2);
  let cssW = 1;
  let cssH = 1;
  let aspect = 1;
  let wide = true;
  let size = [1, 1];
  let tilePx = 110;
  let proj = perspective(FOV, 1, 0.1, 20);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, light ? 1 : 1.75);
    cssW = stage.clientWidth || window.innerWidth;
    cssH = stage.clientHeight || window.innerHeight;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    aspect = cssW / cssH;
    wide = cssW >= 900;
    proj = perspective(FOV, aspect, 0.1, 20);
    size = [2 * halfH * aspect * 1.14, 2 * halfH * 1.14];
    tilePx = wide ? 110 : 84;
    gl.useProgram(program);
    gl.uniformMatrix4fv(u.uProj, false, proj);
    gl.uniform2fv(u.uSize, size);
  }

  function tileWorld(tile) {
    const perPx = (2 * halfH) / cssH;
    return [tile[0] / 100 * tilePx * perPx, tile[1] / 100 * tilePx * perPx];
  }

  // The cloth's place: flat and filling the view, then lifted back for the picker
  // (to the right on wide screens, up on narrow ones).
  function model(pull) {
    const p = easeInOut(pull);
    const tx = wide ? 0.4 * halfH * aspect * p : 0;
    const ty = wide ? 0 : 0.34 * halfH * p;
    const tz = -DIST - (wide ? 2.1 : 1.9) * p;
    const ry = (wide ? -0.3 : -0.12) * p;
    const rx = (wide ? 0.14 : 0.22) * p;
    const rot = multiply(rotateY(ry), rotateX(rx));
    return { m: multiply(translate(tx, ty, tz), rot), rot: rot };
  }

  /* Pointer: the cloth ripples under the mouse, smoothed like a spring. */
  function onPointer(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const rect = stage.getBoundingClientRect();
    const hit = pointOnCloth((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    if (!hit) return;
    state.pointerTarget = hit;
    state.strengthTarget = 1;
  }
  function pointOnCloth(sx, sy) {
    const nx = sx * 2 - 1;
    const ny = 1 - sy * 2;
    const t = Math.tan(FOV / 2);
    const dir = [nx * t * aspect, ny * t, -1];
    const mm = model(state.pull);
    const p0 = [mm.m[12], mm.m[13], mm.m[14]];
    const nrm = [mm.rot[8], mm.rot[9], mm.rot[10]];
    const denom = dir[0] * nrm[0] + dir[1] * nrm[1] + dir[2] * nrm[2];
    if (Math.abs(denom) < 1e-5) return null;
    const s = (p0[0] * nrm[0] + p0[1] * nrm[1] + p0[2] * nrm[2]) / denom;
    const h = [dir[0] * s - p0[0], dir[1] * s - p0[1], dir[2] * s - p0[2]];
    // Back into the cloth's own space (the rotation's transpose).
    return [
      h[0] * mm.rot[0] + h[1] * mm.rot[1] + h[2] * mm.rot[2],
      h[0] * mm.rot[4] + h[1] * mm.rot[5] + h[2] * mm.rot[6],
    ];
  }
  opts.story.addEventListener('pointermove', onPointer, { passive: true });

  /* The canting follows the tip of the wax line. */
  function placeCanting(reveal, mm) {
    const rows = 7;
    const rowPos = Math.min(reveal, 0.99999) * rows;
    const r = Math.floor(rowPos);
    const fx = rowPos - r;
    const tipU = 0.07 + 0.86 * (r % 2 === 0 ? 1 - fx : fx);
    const tipV = 0.075 + 0.85 * (r + 0.5) / rows;
    const x = (tipU - 0.5) * size[0];
    const y = (0.5 - tipV) * size[1];
    const clip = transformPoint(multiply(proj, mm.m), [x, y, 0, 1]);
    const sx = (clip[0] / clip[3] * 0.5 + 0.5) * cssW;
    const sy = (1 - (clip[1] / clip[3] * 0.5 + 0.5)) * cssH;
    const drawing = reveal > 0.002 && reveal < 0.998 && state.flood < 0.02 && sx > -40 && sx < cssW + 40;
    canting.classList.toggle('is-drawing', drawing);
    // The pen's tip is at (6, 142) in its 148px box.
    if (drawing) canting.style.transform = 'translate3d(' + (sx - 6).toFixed(1) + 'px,' + (sy - 142).toFixed(1) + 'px,0)';
  }

  /* Frame loop: runs only while the story is on screen and the tab is visible. */
  let raf = 0;
  let last = 0;
  let visible = true;
  let destroyed = false;
  const start = performance.now();
  const minFrame = light ? 1000 / 31 : 0;

  function frame(now) {
    raf = 0;
    if (destroyed) return;
    schedule();
    if (now - last < minFrame) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    const time = (now - start) / 1000;

    // The opening stroke: the one orchestrated moment, an exponential ease-out.
    const t = Math.max(0, Math.min(1, (now - start - 300) / 1900));
    state.intro = 0.1 * (1 - Math.pow(2, -10 * t));

    const f = state.f;
    const revealTarget = Math.max(state.intro, 0.1 + 0.9 * clamp(f));
    const ease = 1 - Math.exp(-dt * 5);
    state.reveal += (revealTarget - state.reveal) * ease;
    state.flood += (clamp(f - 1) - state.flood) * ease;
    state.waxOff += (clamp((f - 2) * 1.6) - state.waxOff) * ease;
    state.pull += (clamp((f - 2.35) / 0.65) - state.pull) * (1 - Math.exp(-dt * 3.5));

    const spring = 1 - Math.exp(-dt * 6);
    state.pointer[0] += (state.pointerTarget[0] - state.pointer[0]) * spring;
    state.pointer[1] += (state.pointerTarget[1] - state.pointer[1]) * spring;
    state.strength += (state.strengthTarget - state.strength) * spring;
    state.strengthTarget *= Math.exp(-dt * 1.5);

    for (let i = 0; i < 3; i++) state.dye[i] += (state.dyeTarget[i] - state.dye[i]) * (1 - Math.exp(-dt * 4));
    state.mix = Math.min(1, state.mix + dt / 0.7);

    const mm = model(state.pull);
    gl.useProgram(program);
    gl.uniformMatrix4fv(u.uModel, false, mm.m);
    gl.uniformMatrix3fv(u.uNormalMat, false, mat3From(mm.rot));
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uWave, 0.04 + 0.02 * state.pull);
    gl.uniform1f(u.uPull, state.pull);
    gl.uniform3f(u.uPointer, state.pointer[0], state.pointer[1], light ? 0 : state.strength);
    gl.uniform1f(u.uReveal, state.reveal);
    gl.uniform1f(u.uFlood, state.flood);
    gl.uniform1f(u.uWaxOff, state.waxOff);
    gl.uniform3fv(u.uDye, state.dye);
    gl.uniform1f(u.uMix, easeInOut(state.mix));

    const cur = texture(state.current);
    const prev = texture(state.prev);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cur.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, prev.tex);
    gl.uniform2fv(u.uTile, tileWorld(cur.tile));
    gl.uniform2fv(u.uTilePrev, tileWorld(prev.tile));

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);

    placeCanting(state.reveal, mm);
  }

  function schedule() {
    if (!raf && visible && !document.hidden && !destroyed) raf = requestAnimationFrame(frame);
  }

  const io = new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
    last = 0;
    schedule();
  });
  io.observe(opts.story);
  function onVisibility() { last = 0; schedule(); }
  document.addEventListener('visibilitychange', onVisibility);

  const api = {
    onFail: null,
    setStage: function (f) { state.f = f; schedule(); },
    setMotif: function (slug) {
      if (slug === state.current) return;
      state.prev = state.current;
      state.current = slug;
      state.mix = 0;
      state.dyeTarget = hex(motifs[slug].dye);
      schedule();
    },
    resize: resize,
    destroy: function () {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      opts.story.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      stage.classList.remove('is-live');
      canting.classList.remove('is-drawing');
      canvas.remove();
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    },
  };

  canvas.addEventListener('webglcontextlost', function (e) {
    // destroy() drops the context on purpose, and that lands here too. By then a new cloth
    // may be running, so only a real loss may report a failure.
    if (destroyed) return;
    e.preventDefault();
    api.destroy();
    if (api.onFail) api.onFail();
  });

  resize();
  texture(opts.motif);
  stage.classList.add('is-live');
  schedule();
  return api;
}

/* ── Small helpers ────────────────────────────────────────────── */
function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

function buildProgram(gl, vs, fs) {
  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('Cloth shader failed:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }
  const v = compile(gl.VERTEX_SHADER, vs);
  const f = compile(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const p = gl.createProgram();
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.warn('Cloth program failed:', gl.getProgramInfoLog(p));
    return null;
  }
  return p;
}

// 4x4 matrices, column-major (as WebGL expects).
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function translate(x, y, z) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}
function rotateX(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}
function rotateY(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}
function multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let i = 0; i < 4; i++) sum += a[i * 4 + row] * b[col * 4 + i];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}
function transformPoint(m, p) {
  return [0, 1, 2, 3].map(function (row) {
    return m[row] * p[0] + m[4 + row] * p[1] + m[8 + row] * p[2] + m[12 + row] * p[3];
  });
}
function mat3From(m) {
  return new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);
}

// Last, so every constant above exists before the story starts.
if (story) initStory();
