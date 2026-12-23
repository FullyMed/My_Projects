// =====================================================================
// The 3D café table behind the home page's pinned "Three Frogs" story.
//
// Loaded only by Home.js (a dynamic import), only on index.html, and only
// when WebGL works, the visitor hasn't asked for reduced motion and isn't
// saving data. Otherwise the still picture in the stage stays.
//
// The scene: a light-wood table. The three frogs from the logo (and the
// statue at the café's entrance) start stacked: green, yellow, orange. As
// the visitor scrolls, the frogs hop to their seats, the board slides in and
// unfolds, cards are dealt (one hand for the visitor's empty seat at the
// front) and two dice roll. Scroll position drives every step, so scrolling
// back plays it backwards. The mouse makes the frogs look around.
//
// Everything is drawn in code from the logo's shapes and colours; the only
// image it loads is Assets/Images/logo-mark.png (on the board and the cards).
// =====================================================================
import * as THREE from "./vendor/three-0.188.0.module.min.js";

const COLOUR = {
  green: 0x5fbf45,
  yellow: 0xf6c431,
  orange: 0xf27e2c,
  belly: 0xfff1d2,
  cheek: 0xff8f7a,
  ink: 0x1c1410,
};

// Scroll windows (0 = top of the story, 1 = its end). Panel 1 of the story
// shows from 0 to 1/3, panel 2 from 1/3, panel 3 from 2/3.
const HOP = { orange: [0.1, 0.22], yellow: [0.18, 0.3], green: [0.26, 0.38] };
const BOARD_SLIDE = [0.4, 0.5];
const BOARD_UNFOLD = [0.46, 0.6];
const DEAL = [0.6, 0.86];
const DICE = [0.7, 0.94];

// Where the camera looks from (a direction, not a distance) and what it
// looks at. The distance is worked out every frame so the whole table fits
// the free area of the stage (see fitCamera).
const CAMERA_KEYS = [
  { p: 0, from: [0, 0.55, 2], target: [0, 1.05, 0] },
  { p: 0.45, from: [0.55, 0.75, 1], target: [0, 0.25, 0] },
  { p: 1, from: [0.05, 1.7, 0.75], target: [0, 0, 0.25] },
];

const TABLE = { w: 6.6, d: 5.0, h: 0.32, r: 0.45 };
const BOARD = { size: 2.4, t: 0.05 };
const CARD = { w: 0.42, t: 0.012, d: 0.6 };
const DIE = 0.28;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const window01 = (p, [a, b]) => smooth(clamp((p - a) / (b - a), 0, 1));
const lerp = (a, b, t) => a + (b - a) * t;

// Small seeded random so the wood grain is the same on every visit
function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// getFrame() returns the free area of the stage, in pixels from the canvas's
// top-left corner: the part not covered by the navbar, "Three", "Frogs" or
// the story text. The table always fits inside it, so the text never sits on
// the light wood.
export function startStory({ canvas, getProgress, getFrame, lite = false, onReady = () => {}, onFail = () => {} }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lite,
      alpha: true,
      powerPreference: lite ? "low-power" : "high-performance",
    });
  } catch (err) {
    onFail(err);
    return null;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
  if (THREE.NeutralToneMapping !== undefined) renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);

  // ── Light: warm café lamps from above, a cool rim from behind ──
  scene.add(new THREE.HemisphereLight(0xfff3df, 0x24402f, lite ? 2.3 : 1.2));
  const key = new THREE.DirectionalLight(0xffe7c4, lite ? 2.0 : 2.6);
  key.position.set(-3.5, 7, 4.5);
  if (!lite) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 20 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 4;
  }
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd6f2ff, 0.7);
  rim.position.set(4, 3, -5);
  scene.add(rim);

  if (!lite) {
    // A tiny "room" for reflections: glossy frogs pick up the lamps
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x2b2418);
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0d0).multiplyScalar(4) });
    const leaf = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4f9a52).multiplyScalar(1.4) });
    [[-2, 4, 0], [2, 4, 1], [0, 4, -2]].forEach(([x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.6), lamp);
      m.position.set(x, y, z);
      room.add(m);
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), leaf);
    wall.position.set(0, 1, -5);
    room.add(wall);
    scene.environment = pmrem.fromScene(room, 0.03).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
  }

  // ── Textures drawn on canvas ──
  function canvasTexture(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.userData.redraw = fn => { fn(c.getContext("2d"), w, h); tex.needsUpdate = true; };
    return tex;
  }

  const woodTex = canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = "#d9b07a";
    ctx.fillRect(0, 0, w, h);
    const rand = seeded(7);
    for (let i = 0; i < 150; i++) {
      const y = rand() * h;
      const amp = 2 + rand() * 7;
      const freq = 0.002 + rand() * 0.006;
      const dark = rand() < 0.55;
      ctx.strokeStyle = dark
        ? `rgba(150, 98, 52, ${0.05 + rand() * 0.12})`
        : `rgba(246, 216, 164, ${0.08 + rand() * 0.14})`;
      ctx.lineWidth = 1 + rand() * 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const yy = y + Math.sin(x * freq + i) * amp;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(1 / TABLE.w, 1 / TABLE.d);
  woodTex.offset.set(0.5, 0.5);

  const logo = new Image();
  const boardSize = lite ? 512 : 1024;
  const drawBoard = (ctx, s) => {
    ctx.fillStyle = "#1f5a3a";
    ctx.fillRect(0, 0, s, s);
    const m = s * 0.05;
    ctx.fillStyle = "#f6eedb";
    roundRect(ctx, m, m, s - 2 * m, s - 2 * m, s * 0.03);
    ctx.fill();
    const inset = m * 1.5;
    const inner = s - 2 * inset;
    ctx.fillStyle = "#2a6e47";
    roundRect(ctx, inset, inset, inner, inner, s * 0.025);
    ctx.fill();
    // A loop of tiles in the frogs' colours around the edge
    const n = 9;
    const step = inner / n;
    const pad = step * 0.09;
    const tileColours = ["#5fbf45", "#f6c431", "#f27e2c", "#f6eedb"];
    let k = 0;
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (row !== 0 && row !== n - 1 && col !== 0 && col !== n - 1) continue;
        ctx.fillStyle = tileColours[k++ % tileColours.length];
        roundRect(ctx, inset + col * step + pad, inset + row * step + pad, step - 2 * pad, step - 2 * pad, step * 0.18);
        ctx.fill();
      }
    }
    // Lily pad in the middle, with the café's frog mark on it
    const c = s / 2;
    const r = inner * 0.27;
    ctx.fillStyle = "#4c9a52";
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, r, -Math.PI * 0.38, Math.PI * 1.5 - Math.PI * 0.08);
    ctx.closePath();
    ctx.fill();
    if (logo.complete && logo.naturalWidth) {
      const size = r * 1.2;
      ctx.drawImage(logo, c - size / 2, c - size / 2, size, size);
    }
  };
  const boardTex = canvasTexture(boardSize, boardSize, drawBoard);

  const drawCardBack = (ctx, w, h) => {
    ctx.fillStyle = "#0c2418";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#f6eedb";
    ctx.lineWidth = w * 0.04;
    roundRect(ctx, w * 0.07, w * 0.07, w - w * 0.14, h - w * 0.14, w * 0.06);
    ctx.stroke();
    if (logo.complete && logo.naturalWidth) {
      const size = w * 0.56;
      ctx.drawImage(logo, (w - size) / 2, (h - size) / 2, size, size);
    }
  };
  const cardBackTex = canvasTexture(256, 366, drawCardBack);
  const boardBackTex = canvasTexture(256, 512, drawCardBack);

  logo.onload = () => {
    boardTex.userData.redraw(drawBoard);
    cardBackTex.userData.redraw(drawCardBack);
    boardBackTex.userData.redraw(drawCardBack);
  };
  logo.src = "Assets/Images/logo-mark.png";

  // ── Materials ──
  const glossy = (color, extra = {}) => lite
    ? new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, ...extra })
    : new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.25, ...extra });

  const mat = {
    green: glossy(COLOUR.green),
    yellow: glossy(COLOUR.yellow),
    orange: glossy(COLOUR.orange),
    belly: glossy(COLOUR.belly),
    cheek: glossy(COLOUR.cheek, { roughness: 0.6 }),
    white: glossy(0xffffff, { roughness: 0.18 }),
    pupil: glossy(0x141414, { roughness: 0.15 }),
    glint: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: new THREE.MeshStandardMaterial({ color: COLOUR.ink, roughness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62 }),
    woodSide: new THREE.MeshStandardMaterial({ color: 0xc89a62, roughness: 0.7 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf6eedb, roughness: 0.75 }),
  };

  const detail = lite ? [20, 14] : [40, 28];
  const sphere = new THREE.SphereGeometry(1, detail[0], detail[1]);
  const shadowed = (mesh, cast = true, receive = false) => {
    mesh.castShadow = cast && !lite;
    mesh.receiveShadow = receive && !lite;
    return mesh;
  };
  const blob = (geometry, material, [sx, sy, sz], [x, y, z]) => {
    const m = shadowed(new THREE.Mesh(geometry, material));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    return m;
  };

  // ── The table ──
  const tableShape = new THREE.Shape();
  {
    const { w, d, r } = TABLE;
    const x = -w / 2, y = -d / 2;
    tableShape.moveTo(x + r, y);
    tableShape.lineTo(x + w - r, y);
    tableShape.quadraticCurveTo(x + w, y, x + w, y + r);
    tableShape.lineTo(x + w, y + d - r);
    tableShape.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    tableShape.lineTo(x + r, y + d);
    tableShape.quadraticCurveTo(x, y + d, x, y + d - r);
    tableShape.lineTo(x, y + r);
    tableShape.quadraticCurveTo(x, y, x + r, y);
  }
  const tableGeo = new THREE.ExtrudeGeometry(tableShape, {
    depth: TABLE.h, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: lite ? 6 : 12,
  });
  const table = shadowed(new THREE.Mesh(tableGeo, [mat.wood, mat.woodSide]), false, true);
  table.rotation.x = -Math.PI / 2;
  table.position.y = -TABLE.h - 0.03; // top surface at y = 0
  scene.add(table);
  // No legs: the tabletop floats on the page's own colour, so nothing runs
  // down behind "Frogs" or the story text.

  // ── The frogs ──
  const mouthGeo = new THREE.TorusGeometry(0.2, 0.035, 8, 24, Math.PI);

  function makeFrog(colour) {
    const group = new THREE.Group();
    const skin = mat[colour];
    group.add(blob(sphere, skin, [1.12, 0.78, 1], [0, 0.78, 0]));
    group.add(blob(sphere, mat.belly, [0.7, 0.4, 0.42], [0, 0.42, 0.64]));
    const eyes = [];
    for (const side of [-1, 1]) {
      group.add(blob(sphere, skin, [0.3, 0.13, 0.36], [side * 0.56, 0.1, 0.62]));    // foot
      group.add(blob(sphere, mat.cheek, [0.15, 0.09, 0.06], [side * 0.62, 0.92, 0.79])); // cheek
      const eye = new THREE.Group();
      eye.position.set(side * 0.47, 1.36, 0.3);
      eye.add(blob(sphere, mat.white, [0.34, 0.34, 0.34], [0, 0, 0]));
      const look = new THREE.Group();
      look.add(blob(sphere, mat.pupil, [0.19, 0.19, 0.19], [0, 0, 0.2]));
      const glint = new THREE.Mesh(sphere, mat.glint);
      glint.scale.setScalar(0.055);
      glint.position.set(0.07, 0.08, 0.38);
      look.add(glint);
      eye.add(look);
      group.add(eye);
      eyes.push({ eye, look });
    }
    // A smile: the lower half of a ring, set just in front of the face
    const mouth = shadowed(new THREE.Mesh(mouthGeo, mat.mouth), false);
    mouth.rotation.z = Math.PI;
    mouth.scale.set(1, 0.8, 1.4);
    mouth.position.set(0, 1.04, 0.985);
    group.add(mouth);
    scene.add(group);
    return { group, eyes, blinkAt: 1 + Math.random() * 3, blink: 0 };
  }

  // Bottom to top, as on the logo and the statue. `stack` is the spot on the
  // stack (x, y, z); `seat` is where the frog sits once the game starts.
  const frogs = [
    { colour: "green", s: 0.62, stack: [0, 0, 0.05], seat: [2.15, 0, 0.35], hop: HOP.green },
    { colour: "yellow", s: 0.52, stack: [0, 0.9, -0.12], seat: [0, 0, -1.95], hop: HOP.yellow },
    { colour: "orange", s: 0.44, stack: [0, 1.65, -0.25], seat: [-2.15, 0, 0.35], hop: HOP.orange },
  ].map((f, i) => {
    const frog = makeFrog(f.colour);
    // Face the middle of the board, turned a little towards the visitor
    const seatYaw = Math.atan2(-f.seat[0], -f.seat[2] + 2.2);
    return { ...f, ...frog, seatYaw, phase: i * 1.7 };
  });

  // Soft round shadows under the frogs when real shadows are off
  let blobShadows = [];
  if (lite) {
    const shadowTex = canvasTexture(128, 128, (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, "rgba(40, 24, 10, 0.45)");
      g.addColorStop(1, "rgba(40, 24, 10, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    });
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const plane = new THREE.PlaneGeometry(1, 1);
    blobShadows = frogs.map(() => {
      const m = new THREE.Mesh(plane, shadowMat);
      m.rotation.x = -Math.PI / 2;
      scene.add(m);
      return m;
    });
  }

  // ── The board: two halves, the right one hinged in the middle ──
  const halfGeo = new THREE.BoxGeometry(BOARD.size / 2, BOARD.t, BOARD.size);
  const halfMats = offsetX => {
    const top = boardTex.clone();
    top.repeat.set(0.5, 1);
    top.offset.set(offsetX, 0);
    const back = boardBackTex.clone();
    back.repeat.set(1, 1);
    // +x, -x, +y (printed side), -y (back), +z, -z
    return [mat.cream, mat.cream, new THREE.MeshStandardMaterial({ map: top, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ map: back, roughness: 0.6 }), mat.cream, mat.cream];
  };
  const board = new THREE.Group();
  const leftHalf = shadowed(new THREE.Mesh(halfGeo, halfMats(0)), true, true);
  leftHalf.position.set(-BOARD.size / 4, BOARD.t / 2, 0);
  board.add(leftHalf);
  const hinge = new THREE.Group();
  hinge.position.set(0, BOARD.t, 0);
  const rightHalf = shadowed(new THREE.Mesh(halfGeo, halfMats(0.5)), true, true);
  rightHalf.position.set(BOARD.size / 4, -BOARD.t / 2, 0);
  hinge.add(rightHalf);
  board.add(hinge);
  scene.add(board);
  const boardFrom = new THREE.Vector3(-1.75, 0, -1.25);
  const boardTo = new THREE.Vector3(0, 0, 0);

  // ── Cards: three for each seat, the fourth hand for the visitor ──
  const cardGeo = new THREE.BoxGeometry(CARD.w, CARD.t, CARD.d);
  const cardMats = [mat.cream, mat.cream, new THREE.MeshStandardMaterial({ map: cardBackTex, roughness: 0.5 }), mat.cream, mat.cream, mat.cream];
  const deck = new THREE.Vector3(2.15, 0, 1.55);
  const seatsForCards = [
    { x: -0.82, z: 0, yaw: Math.PI / 2 },
    { x: 0, z: -0.82, yaw: 0 },
    { x: 0.82, z: 0, yaw: -Math.PI / 2 },
    { x: 0, z: 0.86, yaw: 0 },
  ];
  const cards = [];
  for (let i = 0; i < 12; i++) {
    const mesh = shadowed(new THREE.Mesh(cardGeo, cardMats), true, true);
    scene.add(mesh);
    const seat = seatsForCards[i % 4];
    const k = Math.floor(i / 4); // which card in that hand
    const fan = (k - 1) * 0.2;
    const along = Math.abs(Math.sin(seat.yaw)) > 0.5 ? [0, fan] : [fan, 0];
    cards.push({
      mesh,
      from: new THREE.Vector3(deck.x, CARD.t / 2 + (11 - i) * CARD.t, deck.z),
      to: new THREE.Vector3(seat.x + along[0], BOARD.t + CARD.t / 2 + k * CARD.t, seat.z + along[1]),
      yaw: seat.yaw + (k - 1) * 0.12,
      start: DEAL[0] + i * ((DEAL[1] - DEAL[0] - 0.07) / 11),
    });
  }

  // ── Dice ──
  const pipFace = n => canvasTexture(128, 128, (ctx, w) => {
    ctx.fillStyle = "#f6eedb";
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = "#0c2418";
    const at = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] }[n];
    at.forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx * w / 4, cy * w / 4, w * 0.09, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  // +x, -x, +y, -y, +z, -z  →  1, 6, 2, 5, 3, 4 (opposite faces add up to 7)
  const dieMats = [1, 6, 2, 5, 3, 4].map(n => new THREE.MeshStandardMaterial({ map: pipFace(n), roughness: 0.35 }));
  const dieGeo = new THREE.BoxGeometry(DIE, DIE, DIE);
  const dice = [
    { from: [2.55, 1.85], to: [0.32, 0.2], face: [Math.PI, 0, 0], yaw: 0.35, delay: 0 },   // shows 5
    { from: [2.85, 1.45], to: [-0.22, -0.28], face: [-Math.PI / 2, 0, 0], yaw: -0.5, delay: 0.04 }, // shows 3
  ].map(d => {
    const holder = new THREE.Group();
    const mesh = shadowed(new THREE.Mesh(dieGeo, dieMats), true, true);
    holder.add(mesh);
    scene.add(holder);
    return { ...d, holder, mesh };
  });

  // ── Size and framing ──
  // The camera's target lands in the middle of the free area (a view offset),
  // and fitCamera() picks the distance so these points all stay inside it:
  // the table's corners, the top of the frog stack and the frogs at their seats.
  const FIT_POINTS = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      FIT_POINTS.push(new THREE.Vector3(sx * TABLE.w / 2, 0, sz * TABLE.d / 2));
      FIT_POINTS.push(new THREE.Vector3(sx * TABLE.w / 2, -TABLE.h, sz * TABLE.d / 2));
    }
  }
  FIT_POINTS.push(new THREE.Vector3(0, 2.75, 0), new THREE.Vector3(-2.15, 1.1, 0.35),
    new THREE.Vector3(2.15, 1.25, 0.35), new THREE.Vector3(0, 1.0, -1.95));

  let width = 1, height = 1;
  let area = { left: 0, top: 0, right: 1, bottom: 1, cx: 0.5, cy: 0.5 };
  function resize() {
    const box = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(box.width));
    height = Math.max(1, Math.round(box.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const f = (getFrame && getFrame()) || { left: 0, top: 0, right: width, bottom: height };
    // Never smaller than a quarter of the stage, whatever the layout does
    const right = Math.max(f.right, f.left + width * 0.25);
    const bottom = Math.max(f.bottom, f.top + height * 0.25);
    area = { left: f.left, top: f.top, right, bottom, cx: (f.left + right) / 2, cy: (f.top + bottom) / 2 };
    camera.setViewOffset(width, height, width / 2 - area.cx, height / 2 - area.cy, width, height);
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();
  // The words change size once the web font arrives
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
  window.addEventListener("resize", resize);

  // ── Pointer: frogs look towards it (mouse and pen only) ──
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0 };
  const onPointer = e => {
    if (e.pointerType === "touch") return;
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });

  // ── One frame of the story ──
  const camPos = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let progress = getProgress();
  let time = 0;

  const dir = new THREE.Vector3();
  const ndc = new THREE.Vector3();

  function cameraAt(p) {
    let i = 0;
    while (i < CAMERA_KEYS.length - 2 && p > CAMERA_KEYS[i + 1].p) i++;
    const k0 = CAMERA_KEYS[i], k1 = CAMERA_KEYS[i + 1];
    const t = smooth(clamp((p - k0.p) / (k1.p - k0.p), 0, 1));
    camTarget.set(...k0.target).lerp(b.set(...k1.target), t);
    dir.set(...k0.from).normalize().lerp(a.set(...k1.from).normalize(), t);
  }

  // Move the camera along `dir` until every fit point is inside the frame.
  // Sizes on screen shrink roughly with distance, so a few rounds settle it.
  function fitCamera() {
    dir.normalize();
    let dist = 14;
    for (let round = 0; round < 4; round++) {
      camera.position.copy(camTarget).addScaledVector(dir, dist);
      camera.lookAt(camTarget);
      camera.updateMatrixWorld();
      let need = 0.01;
      for (const pt of FIT_POINTS) {
        ndc.copy(pt).project(camera);
        const px = (ndc.x + 1) / 2 * width;
        const py = (1 - ndc.y) / 2 * height;
        const rx = px >= area.cx ? (px - area.cx) / (area.right - area.cx) : (area.cx - px) / (area.cx - area.left);
        const ry = py >= area.cy ? (py - area.cy) / (area.bottom - area.cy) : (area.cy - py) / (area.cy - area.top);
        need = Math.max(need, rx, ry);
      }
      dist = clamp(dist * need, 4, 60);
    }
  }

  function update(dt) {
    progress += (getProgress() - progress) * (1 - Math.exp(-dt * 8));
    const p = progress;

    // Springy pointer, so the look has a little weight
    for (const axis of ["x", "y"]) {
      const v = "v" + axis, t = "t" + axis;
      pointer[v] += ((pointer[t] - pointer[axis]) * 40 - pointer[v] * 9) * dt;
      pointer[axis] += pointer[v] * dt;
    }

    cameraAt(p);
    // The mouse turns the view a touch (fitted afterwards, so it stays in frame)
    dir.x += pointer.x * 0.06;
    dir.y -= pointer.y * 0.04;
    fitCamera();

    frogs.forEach((f, i) => {
      const t = window01(p, f.hop);
      const air = Math.sin(Math.PI * t);
      const onStack = 1 - t;
      const x = lerp(f.stack[0], f.seat[0], t) + pointer.x * 0.05 * f.stack[1] * onStack;
      const z = lerp(f.stack[2], f.seat[2], t);
      const y = lerp(f.stack[1], f.seat[1], t) + air * (0.9 + i * 0.12);
      f.group.position.set(x, y, z);
      f.group.rotation.y = lerp(0, f.seatYaw, t) + pointer.x * 0.35;
      f.group.rotation.x = pointer.y * 0.1;
      const breathe = 1 + Math.sin(time * 2.2 + f.phase) * 0.015;
      const stretch = 1 + air * 0.12;
      const squeeze = 1 - air * 0.06;
      f.group.scale.set(f.s * squeeze, f.s * stretch * breathe, f.s * squeeze);

      // Blink now and then
      f.blinkAt -= dt;
      if (f.blinkAt <= 0) { f.blink = 0.16; f.blinkAt = 2.5 + Math.random() * 4; }
      f.blink = Math.max(0, f.blink - dt);
      const lid = f.blink > 0 ? 0.12 : 1;
      f.eyes.forEach(({ eye, look }) => {
        eye.scale.y = lid;
        look.rotation.y = pointer.x * 0.5;
        look.rotation.x = pointer.y * 0.4;
      });

      if (blobShadows[i]) {
        const sh = blobShadows[i];
        // On the table only: the stacked frogs sit on each other, not the wood
        const height = y - f.seat[1] * t;
        sh.position.set(x, 0.004, z);
        const size = f.s * 2.6 * (1 - Math.min(0.5, height * 0.25));
        sh.scale.set(size, size, 1);
        sh.visible = i === 0 || t > 0.05;
      }
    });

    const slide = window01(p, BOARD_SLIDE);
    board.position.lerpVectors(boardFrom, boardTo, slide);
    board.position.y = Math.sin(Math.PI * slide) * 0.3;
    board.rotation.y = lerp(0.5, 0, slide);
    hinge.rotation.z = Math.PI * (1 - window01(p, BOARD_UNFOLD));

    cards.forEach(c => {
      const t = window01(p, [c.start, c.start + 0.07]);
      c.mesh.position.lerpVectors(c.from, c.to, t);
      c.mesh.position.y += Math.sin(Math.PI * t) * 0.55;
      c.mesh.rotation.set(0, lerp(0.2, c.yaw, t), Math.sin(Math.PI * t) * 0.25);
    });

    dice.forEach(d => {
      const t = window01(p, [DICE[0] + d.delay, DICE[1]]);
      const left = 1 - t;
      const restY = BOARD.t * smooth(t) + DIE / 2;
      d.holder.position.set(lerp(d.from[0], d.to[0], t), restY + Math.abs(Math.sin(t * Math.PI * 3)) * left * 0.6, lerp(d.from[1], d.to[1], t));
      d.holder.rotation.y = d.yaw + left * 2;
      d.mesh.rotation.set(d.face[0] + left * Math.PI * 5, d.face[1], d.face[2] + left * Math.PI * 3);
    });
  }

  // ── The loop: runs only while the story is on screen and the tab is visible ──
  let visible = true;
  let rafId = 0;
  let last = 0;
  let ready = false;
  let slowFrames = 0, frames = 0, degraded = lite;

  function frame(now) {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    time += dt;
    update(dt);
    renderer.render(scene, camera);
    if (!ready) { ready = true; onReady(); }

    // A device that can't keep up gets the lighter version
    if (!degraded && ++frames > 20) {
      if (dt > 0.034) slowFrames++;
      if (frames > 110) {
        if (slowFrames > 45) {
          degraded = true;
          renderer.setPixelRatio(1);
          renderer.shadowMap.enabled = false;
          scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
          resize();
        }
        frames = -Infinity; // check once
      }
    }
    rafId = requestAnimationFrame(frame);
  }

  function setRunning(on) {
    if (on && !rafId) { last = 0; rafId = requestAnimationFrame(frame); }
    if (!on && rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }
  let lost = false;
  const sync = () => setRunning(visible && !document.hidden && !lost);
  const io = new IntersectionObserver(entries => {
    visible = entries.some(e => e.isIntersecting);
    sync();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", sync);

  canvas.addEventListener("webglcontextlost", e => {
    e.preventDefault(); // lets the browser give it back
    lost = true;
    sync();
    onFail(new Error("WebGL context lost"));
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    ready = false; // the next frame calls onReady() again
    sync();
  });

  sync();
  return {
    stop() {
      setRunning(false);
      io.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", sync);
      renderer.dispose();
    },
  };
}
