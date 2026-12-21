import {
  BackSide,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  Object3D,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Material, ShaderMaterial, Texture, WebGLRenderTarget } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  BEAD_R,
  BeadColumn,
  buildMotes,
  COLOUR_NAMES,
  damp,
  easeOut,
  floorGeometry,
  floorLight,
  monthTexture,
  PANE_D,
  PANE_H,
  PANE_W,
  readPalette,
  readSky,
  shellGlass,
  wordTexture,
} from './weekParts';
import type { Sky } from './weekParts';

/**
 * The landing page's 3D week: seven glass panes, one per day, that fill with
 * beads. Plain Three.js, no React.
 *
 * One canvas sits behind the whole page. Each section ("chapter") has its own
 * pose: where the panes stand and where the camera is. Scrolling moves the
 * scene from one pose to the next, and each pose is framed inside the empty
 * box that section's layout keeps free for it.
 *
 * It reads its colours from the `--land-*` CSS variables, so the five themes
 * recolour it.
 */

export type Quality = 'full' | 'lite';

/** The sections that have a pose, in page order. */
export const CHAPTERS = ['week', 'day', 'goals', 'month', 'themes', 'end'] as const;
const DAY = 1;
const GOALS = 2;
const MONTH = 3;
const END = 5;

export interface SceneGoal {
  label: string;
  value: number;
  target: number;
}

/** What the visitor has done with the examples on the page. */
export interface SceneState {
  /** three goals, left to right; the one at `todayGoal` fills today's pane */
  goals: SceneGoal[];
  /** for each example task, top to bottom: does it repeat every week? */
  weekly: boolean[];
  /** do the two example events land on the same time? */
  clash: boolean;
}

export interface WeekSceneOptions {
  date: Date;
  state: SceneState;
  quality: Quality;
  /** true when the visitor asked for reduced motion: still frames only */
  still: boolean;
  onFail: () => void;
}

interface Size {
  width: number;
  height: number;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Beads in the other six panes. Only a picture of a week, not anyone's data. */
const TASK_BEADS = [17, 25, 12, 31, 21, 9, 14];
/** Days with an event in the example month. Also only a picture. */
const EVENT_DAYS = [2, 5, 9, 12, 16, 20, 23, 27];

const FULL_PANE = 50;
const FOV = 26;
/** How solid the light version's glass is. */
const LITE_BODY = 0.2;
const CENTRE_Y = 1.72;
const TASK_R = 0.32;
const TILE = 0.94;
const PITCH = 1.02;
const TILE_D = 0.18;

/** 0 = Monday … 6 = Sunday */
const weekdayOf = (date: Date) => (date.getDay() + 6) % 7;
/** The goals fill three neighbouring panes. This is the first of them. */
const firstGoalPane = (today: number) => MathUtils.clamp(today - 1, 0, 4);

interface PanePose {
  x: number;
  z: number;
  turn: number;
  scale: number;
}

interface Pose {
  panes: PanePose[];
  /** the camera's angle: around the week, and above it */
  around: number;
  above: number;
  pixelsPerUnit: number;
  /** how far the disc behind stands to the right */
  sunX: number;
}

interface Word {
  mesh: Mesh;
  material: MeshBasicMaterial;
  /** where it sits on a pane that isn't lit */
  x: number;
}

interface Pane {
  group: Group;
  beads: BeadColumn;
  beadMaterial: MeshStandardMaterial;
  backlight: Mesh;
  day: Word;
  /** other words this pane can show, each in one chapter */
  words: (Word & { chapter: number })[];
  light: ShaderMaterial;
  shade: ShaderMaterial;
  now: PanePose;
  lean: number;
  lift: number;
  lit: number;
  goalness: number;
}

interface Month {
  group: Group;
  tiles: InstancedMesh[];
  cells: { x: number; y: number; delay: number }[];
  numbers: MeshBasicMaterial;
  events: Mesh[];
  todayTile: Group;
  todayNumber: MeshBasicMaterial;
  pair: [Mesh, Mesh];
  /** how much of the month has been laid out so far */
  grown: number;
  gap: number;
  height: number;
}

const smooth = (t: number) => MathUtils.smoothstep(t, 0, 1);

export class WeekScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 120);
  private readonly background = new Color();
  private readonly envTarget: WebGLRenderTarget;
  private readonly glass: MeshPhysicalMaterial;
  private readonly tileGlass: MeshPhysicalMaterial;
  private readonly shell = shellGlass();
  private readonly tileShell = shellGlass();
  private readonly solid = new MeshStandardMaterial({ roughness: 0.28, metalness: 0 });
  private readonly eventColour = new MeshStandardMaterial({ roughness: 0.4, metalness: 0 });
  private readonly glowing = new MeshBasicMaterial();
  private readonly sun: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly sunShadow: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly motes: ReturnType<typeof buildMotes>;
  private readonly textures: Texture[] = [];
  private readonly glassMeshes: Mesh[] = [];
  private readonly dummy = new Object3D();

  private readonly today: number;
  private readonly panes: Pane[];
  private readonly nextWeek: Pane;
  /** the example day's tasks as four big beads, and their copies in next week */
  private readonly tasks: Mesh[] = [];
  private readonly copies: { mesh: Mesh; travel: number; size: number; level: number }[] = [];
  private readonly month: Month;

  private state: SceneState;
  private readonly from = readPalette();
  private readonly now = readPalette();
  private to = readPalette();
  private skyFrom = readSky();
  private sky = readSky();
  private skyTo = readSky();
  private blend = 1;

  private quality: Quality;
  private pixelRatio: number;
  private width = 1;
  private height = 1;
  private poses: Pose[] = [];
  /** where the visitor is: 1.5 is halfway from the second chapter to the third */
  private at = 0;
  private atTo = 0;
  private chapter = 0;
  private readonly middle = new Vector2(0, 0);
  private frameId = 0;
  private last = 0;
  private time = 0;
  private intro = 0;
  private running = false;
  private readonly pointer = new Vector2(0, 0);
  private readonly pointerEased = new Vector2(0, 0);
  private readonly pointerWorld = new Vector3(99, 99, 0);
  private pointerActive = false;
  private readonly raycaster = new Raycaster();
  private readonly frontPlane = new Plane(new Vector3(0, 0, 1), 0);
  private frames = 0;
  private frameTotal = 0;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: WeekSceneOptions) {
    this.quality = options.quality;
    this.state = options.state;
    this.today = weekdayOf(options.date);
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // No tone mapping: the canvas background has to match the page's exactly.
    this.renderer.toneMapping = NoToneMapping;
    this.pixelRatio = Math.min(window.devicePixelRatio, this.quality === 'full' ? 2 : 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.transmissionResolutionScale = 0.75;
    canvas.addEventListener('webglcontextlost', this.handleLost);

    this.scene.background = this.background;
    this.envTarget = this.buildEnvironment();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.7;

    const key = new DirectionalLight(0xffffff, 1.7);
    key.position.set(4, 6, 5);
    this.scene.add(key, new HemisphereLight(0xffffff, 0x777777, 0.7));

    this.glass = new MeshPhysicalMaterial({
      transmission: 1,
      thickness: 0.14,
      ior: 1.18,
      roughness: 0.02,
      metalness: 0,
      attenuationDistance: 1.1,
      specularIntensity: 1,
      envMapIntensity: 0.9,
    });
    this.tileGlass = this.glass.clone();

    this.sun = new Mesh(new CircleGeometry(1, 96), new MeshBasicMaterial());
    this.sunShadow = new Mesh(new CircleGeometry(1, 96), new MeshBasicMaterial());
    this.scene.add(this.sun, this.sunShadow);

    this.motes = buildMotes(this.quality === 'full' ? 340 : 150);
    this.scene.add(this.motes.points);

    [this.panes, this.nextWeek] = this.buildPanes();
    this.buildTasks();
    this.month = this.buildMonth();
    this.showGlass(this.quality === 'full');
    this.applyPalette();

    if (options.still) {
      this.intro = 1;
      this.motes.material.uniforms.uTime.value = 20;
    } else {
      window.addEventListener('pointermove', this.handlePointer, { passive: true });
      document.documentElement.addEventListener('pointerleave', this.handlePointerLeave);
    }
  }

  /* ── Public controls ─────────────────────────────────── */

  /** Fit the canvas to the window, and each chapter's pose to its stage. */
  resize(width: number, height: number, stages: Size[]) {
    if (width < 1 || height < 1) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.motes.material.uniforms.uScale.value =
      (height * this.pixelRatio) / (2 * Math.tan(MathUtils.degToRad(FOV / 2)));
    this.poses = this.buildPoses(stages.map(s => ({ width: Math.max(s.width, 60), height: Math.max(s.height, 60) })));
    this.requestStill();
  }

  /**
   * `at` counts chapters (1.5 is halfway from the second to the third), and
   * x and y are where the middle of the picture belongs in the window.
   */
  setView(at: number, x: number, y: number) {
    this.atTo = MathUtils.clamp(at, 0, CHAPTERS.length - 1);
    this.middle.set(x, y);
    this.requestStill();
  }

  setState(state: SceneState) {
    this.state = state;
    this.pour(0);
    this.requestStill();
  }

  /** Call after `data-theme` changes on <html>. */
  refreshTheme() {
    COLOUR_NAMES.forEach(n => this.from[n].copy(this.now[n]));
    this.to = readPalette();
    this.skyFrom = [...this.sky];
    this.skyTo = readSky();
    this.blend = this.options.still ? 1 : 0;
    if (this.options.still) this.applyPalette();
    this.requestStill();
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = performance.now();
    this.frames = 0;
    this.frameTotal = 0;
    if (this.options.still) this.requestStill();
    else this.frameId = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frameId);
  }

  dispose() {
    this.stop();
    this.disposed = true;
    window.removeEventListener('pointermove', this.handlePointer);
    document.documentElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.scene.traverse(object => {
      if (object instanceof Mesh || object instanceof Points) {
        object.geometry.dispose();
        (object.material as Material).dispose();
      }
      if (object instanceof InstancedMesh) object.dispose();
    });
    this.textures.forEach(t => t.dispose());
    this.envTarget.dispose();
    this.renderer.dispose();
  }

  /* ── Building ────────────────────────────────────────── */

  /** A white photo studio, drawn in code, for the glass to reflect. */
  private buildEnvironment() {
    const studio = new Scene();
    const room = new Mesh(new SphereGeometry(20, 24, 16), new MeshBasicMaterial({ color: 0x9a9a9a, side: BackSide }));
    studio.add(room);
    const softbox = (x: number, y: number, z: number, w: number, h: number, power: number) => {
      const material = new MeshBasicMaterial();
      material.color.setScalar(power);
      const box = new Mesh(new PlaneGeometry(w, h), material);
      box.position.set(x, y, z);
      box.lookAt(0, 0, 0);
      studio.add(box);
    };
    softbox(-9, 4, 6, 3, 14, 7);
    softbox(9, 5, 4, 5, 9, 5);
    softbox(0, 12, 0, 12, 5, 4);
    softbox(3, 2, -12, 8, 6, 3);
    const generator = new PMREMGenerator(this.renderer);
    const target = generator.fromScene(studio, 0.03);
    generator.dispose();
    studio.traverse(object => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        (object.material as Material).dispose();
      }
    });
    return target;
  }

  private word(text: string, largest?: number) {
    const texture = wordTexture(text, largest);
    this.textures.push(texture);
    return new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  }

  private buildPanes(): [Pane[], Pane] {
    const full = this.quality === 'full';
    const glassGeometry = new RoundedBoxGeometry(PANE_W, PANE_H, PANE_D, full ? 5 : 3, 0.09);
    const beadGeometry = new IcosahedronGeometry(BEAD_R, full ? 3 : 2);
    const wordGeometry = new PlaneGeometry(0.84, 0.28);
    const lightGeometry = floorGeometry(3.1, -1.15);
    const shadeGeometry = floorGeometry(0.75, -0.2);
    // Grows from the floor, so a pane can light up.
    const backGeometry = new RoundedBoxGeometry(PANE_W - 0.1, PANE_H - 0.1, 0.02, 2, 0.01).translate(0, PANE_H / 2, 0);

    const write = (group: Group, text: string, x = 0, largest?: number): Word => {
      const material = this.word(text, largest);
      const mesh = new Mesh(wordGeometry, material);
      mesh.position.set(x, PANE_H - 0.34, PANE_D / 2 + 0.012);
      mesh.renderOrder = 3;
      group.add(mesh);
      return { mesh, material, x };
    };

    const make = (name: string, isToday: boolean): Pane => {
      const group = new Group();
      const glass = new Mesh(glassGeometry, this.glass);
      glass.position.y = PANE_H / 2;
      this.glassMeshes.push(glass);
      const shell = new Mesh(glassGeometry, this.shell);
      shell.position.y = PANE_H / 2;
      shell.renderOrder = 2;

      const beadMaterial = new MeshStandardMaterial({ roughness: 0.34, metalness: 0 });
      const beads = new BeadColumn(beadGeometry, beadMaterial, FULL_PANE);
      const backlight = new Mesh(backGeometry, this.glowing);
      backlight.position.z = -PANE_D / 2 + 0.03;

      const shade = floorLight();
      shade.uniforms.uStrength.value = 0.2;
      const shadeMesh = new Mesh(shadeGeometry, shade);
      shadeMesh.position.y = 0.002;
      const light = floorLight();
      const lightMesh = new Mesh(lightGeometry, light);
      lightMesh.position.y = 0.004;

      group.add(glass, shell, beads.mesh, backlight, shadeMesh, lightMesh);
      this.scene.add(group);
      return {
        group, beads, beadMaterial, backlight, light, shade,
        // Short day names sit a little left, clear of the next pane's edge.
        day: DAYS.includes(name) ? write(group, name, -0.07, 84) : write(group, name),
        words: [],
        now: { x: 0, z: 0, turn: 0, scale: 1 },
        lean: 0,
        lift: 0,
        lit: isToday ? 1 : 0,
        goalness: isToday ? 1 : 0,
      };
    };

    const panes = DAYS.map((day, i) => make(day, i === this.today));
    const also = (pane: Pane, text: string, chapter: number) =>
      pane.words.push({ ...write(pane.group, text), chapter });
    also(panes[this.today], 'This week', DAY);
    this.state.goals.forEach((goal, i) => also(panes[firstGoalPane(this.today) + i], goal.label, GOALS));
    panes.forEach((pane, i) => pane.beads.setCount(this.beadsIn(i), this.options.still, 0.35 + i * 0.09));
    return [panes, make('Next week', false)];
  }

  private buildTasks() {
    const geometry = new SphereGeometry(TASK_R, 40, 28);
    this.state.weekly.forEach((weekly, i) => {
      const task = new Mesh(geometry, this.solid);
      const copy = new Mesh(geometry, this.solid);
      this.scene.add(task, copy);
      this.tasks.push(task);
      this.copies.push({ mesh: copy, travel: weekly ? 1 : 0, size: weekly ? 1 : 0, level: this.levelInNextWeek(i) });
    });
  }

  /** This month as a wall of glass tiles, laid out like the app's calendar. */
  private buildMonth(): Month {
    const { date } = this.options;
    const firstCell = weekdayOf(new Date(date.getFullYear(), date.getMonth(), 1));
    const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const rows = Math.ceil((firstCell + days) / 7);
    const height = (rows + 1) * PITCH;
    const group = new Group();
    group.position.y = CENTRE_Y;
    group.visible = false;

    const place = (day: number) => {
      const cell = firstCell + day - 1;
      const column = cell % 7;
      const row = Math.floor(cell / 7);
      return { x: (column - 3) * PITCH, y: height / 2 - (row + 1.5) * PITCH, delay: (column + row) * 0.055 };
    };
    const cells = Array.from({ length: days }, (_, i) => i + 1).filter(day => day !== date.getDate()).map(place);

    const geometry = new RoundedBoxGeometry(TILE, TILE, TILE_D, 3, 0.08);
    const glass = new InstancedMesh(geometry, this.tileGlass, cells.length);
    const shell = new InstancedMesh(geometry, this.tileShell, cells.length);
    const tiles = [glass, shell];
    tiles.forEach(mesh => (mesh.frustumCulled = false));
    shell.renderOrder = 2;
    this.glassMeshes.push(glass);

    const texture = monthTexture(DAYS, firstCell, days, rows, date.getDate());
    this.textures.push(texture);
    const numbers = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
    const numbersMesh = new Mesh(new PlaneGeometry(PITCH * 7, height), numbers);
    numbersMesh.position.z = TILE_D / 2 + 0.012;
    numbersMesh.renderOrder = 3;
    group.add(glass, shell, numbersMesh);

    const eventGeometry = new SphereGeometry(0.1, 24, 16);
    const events = EVENT_DAYS.filter(day => day !== date.getDate()).map(day => {
      const { x, y } = place(day);
      const mesh = new Mesh(eventGeometry, this.eventColour);
      mesh.position.set(x, y - 0.2, TILE_D / 2 + 0.06);
      group.add(mesh);
      return mesh;
    });

    const todayTile = new Group();
    const { x, y } = place(date.getDate());
    todayTile.position.set(x, y, 0.2);
    const todayNumber = this.word(String(date.getDate()));
    const number = new Mesh(new PlaneGeometry(1.08, 0.36), todayNumber);
    number.position.set(0, 0.16, TILE_D / 2 + 0.012);
    number.renderOrder = 3;
    const pairGeometry = new SphereGeometry(0.13, 28, 20);
    const pair: [Mesh, Mesh] = [new Mesh(pairGeometry, this.solid), new Mesh(pairGeometry, this.solid)];
    pair.forEach(mesh => mesh.position.set(0, -0.2, TILE_D / 2 + 0.08));
    todayTile.add(new Mesh(geometry, this.glowing), number, ...pair);
    group.add(todayTile);

    this.scene.add(group);
    return {
      group, tiles, cells, numbers, events, todayTile, todayNumber, pair, height,
      grown: -1,
      gap: this.state.clash ? 0 : 1,
    };
  }

  /** Real glass, or the light version's shell on its own. */
  private showGlass(real: boolean) {
    this.glassMeshes.forEach(mesh => (mesh.visible = real));
    this.shell.uniforms.uBase.value = real ? 0 : LITE_BODY;
    this.tileShell.uniforms.uBase.value = real ? 0 : LITE_BODY;
  }

  /* ── Poses ───────────────────────────────────────────── */

  private buildPoses(stages: Size[]): Pose[] {
    const { today } = this;
    const fit = (stage: Size, width: number, height: number) => Math.min(stage.width / width, stage.height / height);
    /** 0 on a narrow stage, 1 on a wide one. */
    const openness = (stage: Size) => MathUtils.clamp((stage.width / stage.height - 1.25) / 0.85, 0, 1);

    // The week as a folding screen. It closes up when the stage is narrow, and
    // `side` says which way the panes turn.
    const week = (stage: Size, side: 1 | -1) => {
      const open = openness(stage);
      const spacing = MathUtils.lerp(0.74, 1.2, open);
      const turn = MathUtils.lerp(0.86, 0.56, open);
      return {
        panes: this.panes.map((_, i) => {
          const d = i - 3;
          const isToday = i === today;
          return {
            x: d * spacing,
            z: d * d * 0.05 + (isToday ? 0.42 : 0),
            turn: side * (turn - (isToday ? turn * 0.45 : 0)) - d * 0.055,
            scale: 1,
          };
        }),
        pixelsPerUnit: fit(stage, spacing * 6 + PANE_W + 0.5, PANE_H + 0.62),
      };
    };

    const [first, day, goals, month, themes, end] = stages;
    const firstGoal = firstGoalPane(today);
    const goalScale = Math.min(goals.height / (PANE_H + 0.5), ((goals.width / 3) * 0.86) / PANE_W);
    const endOpen = openness(end);
    const endSpacing = MathUtils.lerp(0.8, 1.16, endOpen);

    return [
      { ...week(first, 1), around: 0, above: 0.17, sunX: 1.35 },
      {
        panes: this.panes.map((_, i) =>
          i === today
            ? { x: -0.82, z: 0.5, turn: 0.3, scale: 1 }
            : { x: (i - today) * 1.7, z: -1.5, turn: 1.2, scale: 0 },
        ),
        around: -0.16,
        above: 0.14,
        pixelsPerUnit: fit(day, 3.9, PANE_H + 0.75),
        sunX: 0,
      },
      {
        // Each pane stands above its own buttons, so the gap comes from the page.
        panes: this.panes.map((_, i) => {
          const slot = i - firstGoal;
          return slot >= 0 && slot < 3
            ? { x: ((slot - 1) * goals.width) / 3 / goalScale, z: 0, turn: 0.2, scale: 1 }
            : { x: (i - today) * 2.2, z: -2, turn: 1, scale: 0 };
        }),
        around: 0,
        above: 0.08,
        pixelsPerUnit: goalScale,
        sunX: 0,
      },
      {
        panes: this.panes.map((_, i) => ({ x: (i - 3) * PITCH, z: 0, turn: 0, scale: 0 })),
        around: 0.2,
        above: 0.1,
        pixelsPerUnit: fit(month, PITCH * 7 + 0.45, this.month.height + 0.1),
        sunX: 1.2,
      },
      { ...week(themes, -1), around: 0.12, above: 0.1, sunX: 1.35 },
      {
        panes: this.panes.map((_, i) => ({
          x: (i - 3) * endSpacing,
          z: (i - 3) ** 2 * 0.06,
          turn: MathUtils.lerp(0.62, 0, endOpen) - (i - 3) * 0.075,
          scale: 1,
        })),
        around: 0,
        above: 0.2,
        pixelsPerUnit: fit(end, endSpacing * 6 + PANE_W + 0.5, PANE_H + 0.7),
        sunX: 0,
      },
    ];
  }

  /** How much of a chapter is on screen: 1 while it's held, 0 when it isn't. */
  private share(chapter: number) {
    return Math.max(0, 1 - Math.abs(this.at - chapter));
  }

  private isGoalPane(i: number) {
    const slot = i - firstGoalPane(this.today);
    return i === this.today || (this.chapter === GOALS && slot >= 0 && slot < 3);
  }

  /** How many small beads belong in pane `i` in the current chapter. */
  private beadsIn(i: number) {
    if (this.chapter === END) return FULL_PANE;
    if (this.chapter === DAY && i === this.today) return 0;
    if (!this.isGoalPane(i)) return TASK_BEADS[i];
    const goal = this.state.goals[i - firstGoalPane(this.today)];
    return Math.round((goal.value / goal.target) * FULL_PANE);
  }

  private pour(stagger: number) {
    this.panes.forEach((pane, i) => pane.beads.setCount(this.beadsIn(i), this.options.still, i * stagger));
  }

  /** The list reads from the top, and the pane fills from the bottom. */
  private levelInNextWeek(task: number) {
    return this.state.weekly.filter((on, i) => on && i > task).length;
  }

  private applyPalette() {
    const { now, from, to } = this;
    const t = easeOut(this.blend);
    COLOUR_NAMES.forEach(n => (this.blend >= 1 ? now[n].copy(to[n]) : now[n].lerpColors(from[n], to[n], t)));
    this.sky = this.skyTo.map((v, i) => MathUtils.lerp(this.skyFrom[i], v, t)) as Sky;

    this.background.copy(now.bg);
    this.sun.material.color.copy(now.sun);
    this.sunShadow.material.color.copy(now.bg);
    this.glowing.color.copy(now.glow);
    this.solid.color.copy(now.goal);
    this.eventColour.color.copy(now.task);
    [this.glass, this.tileGlass].forEach(material => material.attenuationColor.copy(now.glass));
    [this.shell, this.tileShell].forEach(material => {
      material.uniforms.uTint.value.copy(now.glass);
      material.uniforms.uShine.value.copy(now.glow);
    });
    this.motes.material.uniforms.uColor.value.copy(now.glow);
    this.month.numbers.color.copy(now.ink);
    this.month.todayNumber.color.copy(now.lit);
    [...this.panes, this.nextWeek].forEach(pane => {
      pane.light.uniforms.uColor.value.copy(now.glow);
      pane.shade.uniforms.uColor.value.copy(now.ink);
    });
  }

  /* ── Every frame ─────────────────────────────────────── */

  private readonly tick = (stamp: number) => {
    if (!this.running) return;
    this.frameId = requestAnimationFrame(this.tick);
    const elapsed = stamp - this.last;
    this.last = stamp;
    this.watchSpeed(elapsed);
    this.step(MathUtils.clamp(elapsed / 1000, 0, 0.05));
  };

  /** Still mode: draw once, now or as soon as the scene is on screen. */
  private requestStill() {
    if (!this.options.still || !this.running) return;
    cancelAnimationFrame(this.frameId);
    this.frameId = requestAnimationFrame(() => this.step(0));
  }

  private step(dt: number) {
    if (!this.poses.length) return;
    const { still } = this.options;
    this.time += dt;
    this.intro = still ? 1 : Math.min(1, this.intro + dt / 1.9);
    this.at = still ? this.atTo : damp(this.at, this.atTo, 9, dt);
    if (Math.abs(this.at - this.atTo) < 0.0005) this.at = this.atTo;
    const chapter = Math.round(this.at);
    if (chapter !== this.chapter) {
      this.chapter = chapter;
      this.pour(0.06);
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 0.7);
      this.applyPalette();
    }

    this.pointerEased.x = damp(this.pointerEased.x, this.pointer.x, 4, dt);
    this.pointerEased.y = damp(this.pointerEased.y, this.pointer.y, 4, dt);
    this.placeCamera();
    if (this.pointerActive) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      this.raycaster.ray.intersectPlane(this.frontPlane, this.pointerWorld);
    } else {
      this.pointerWorld.set(99, 99, 0);
    }

    this.movePanes(dt);
    this.moveTasks(dt);
    this.moveMonth(dt);

    if (!still) this.motes.material.uniforms.uTime.value = 20 + this.time;
    this.motes.material.uniforms.uPointer.value.copy(this.pointerWorld);
    this.renderer.render(this.scene, this.camera);
  }

  /** The two poses on either side of `at`, and how far it is between them. */
  private between(): [Pose, Pose, number] {
    const k = Math.min(Math.floor(this.at), CHAPTERS.length - 2);
    return [this.poses[k], this.poses[k + 1], this.at - k];
  }

  private movePanes(dt: number) {
    const { still } = this.options;
    const [a, b, t] = this.between();

    this.panes.forEach((pane, i) => {
      const from = a.panes[i];
      const to = b.panes[i];
      const own = smooth(MathUtils.clamp(t * 1.25 - i * 0.04, 0, 1));
      pane.now.x = MathUtils.lerp(from.x, to.x, own);
      pane.now.z = MathUtils.lerp(from.z, to.z, own);
      pane.now.scale = MathUtils.lerp(from.scale, to.scale, own);
      // The panes start edge-on and turn to face you, Monday first.
      const open = easeOut(MathUtils.clamp(this.intro * 1.7 - i * 0.1, 0, 1));
      pane.now.turn = MathUtils.lerp(1.45, MathUtils.lerp(from.turn, to.turn, own), open);

      const goalness = this.isGoalPane(i) ? 1 : 0;
      const lit = goalness || this.chapter === END ? 1 : 0;
      pane.goalness = still ? goalness : damp(pane.goalness, goalness, 6, dt);
      pane.lit = still ? lit : damp(pane.lit, lit, 6, dt);

      // Goal names and "This week" take the day's place in their own chapter.
      let taken = 0;
      pane.words.forEach(({ material, chapter }) => {
        const share = this.share(chapter);
        taken = Math.max(taken, share);
        material.opacity = smooth(MathUtils.clamp(share * 2.4 - 1.2, 0, 1));
      });
      pane.day.material.opacity = 1 - smooth(MathUtils.clamp(taken * 2.4, 0, 1));
      this.movePane(pane, i, dt);
    });

    const grow = smooth(MathUtils.clamp(this.share(DAY) * 1.6 - 0.5, 0, 1));
    this.nextWeek.now = { x: 0.98, z: -0.75, turn: 0.3, scale: grow };
    this.movePane(this.nextWeek, 8, dt);
  }

  private movePane(pane: Pane, i: number, dt: number) {
    const { x, z, turn, scale } = pane.now;
    pane.group.visible = scale > 0.01;
    if (!pane.group.visible) return;
    // It leans towards the mouse, and never holds quite still.
    const reach = this.pointerWorld.x - x;
    const near = Math.exp(-(reach * reach) / 1.1);
    pane.lean = damp(pane.lean, near * MathUtils.clamp(reach, -0.9, 0.9) * 0.55, 6, dt);
    pane.lift = damp(pane.lift, near * 0.13, 6, dt);
    const breathe = this.options.still ? 0 : Math.sin(this.time * 0.6 + i * 0.7) * 0.018;
    pane.group.rotation.y = turn + pane.lean + breathe;
    pane.group.position.set(x, pane.lift * easeOut(this.intro), z);
    pane.group.scale.setScalar(scale);

    pane.backlight.scale.y = Math.max(0.001, pane.lit);
    pane.backlight.visible = pane.lit > 0.01;
    pane.light.uniforms.uStrength.value = MathUtils.lerp(0.42, 0.95, pane.lit);
    pane.beadMaterial.color.lerpColors(this.now.task, this.now.goal, pane.goalness);
    const words = pane.lit > 0.8 ? this.now.lit : this.now.ink;
    // The lit panel is at the back of the glass, so from the side it looks
    // shifted. The word moves with it, or its end would hang over the edge.
    const dx = this.camera.position.x - x;
    const dz = this.camera.position.z - z;
    const { y: angle } = pane.group.rotation;
    const across = (dx * Math.cos(angle) - dz * Math.sin(angle)) / (dx * Math.sin(angle) + dz * Math.cos(angle));
    const shift = MathUtils.clamp(across * PANE_D, -0.1, 0.1);
    [pane.day, ...pane.words].forEach(word => {
      word.material.color.copy(words);
      word.mesh.position.x = MathUtils.lerp(word.x, shift, pane.lit);
    });
    pane.beads.update(dt);
  }

  private moveTasks(dt: number) {
    const { still } = this.options;
    const share = this.share(DAY);
    const level = (n: number) => TASK_R + 0.05 + n * TASK_R * 2.03;
    const here = this.panes[this.today];
    const there = this.nextWeek;

    this.tasks.forEach((task, i) => {
      const fromBottom = this.tasks.length - 1 - i;
      const drop = smooth(MathUtils.clamp(share * 2.2 - 0.7 - fromBottom * 0.12, 0, 1));
      task.visible = drop > 0.01;
      task.scale.setScalar(Math.min(1, drop * 2.2));
      task.position.set(here.now.x, level(fromBottom) + (1 - drop) * 1.6 + here.lift, here.now.z);

      const copy = this.copies[i];
      if (this.state.weekly[i]) {
        copy.size = 1;
        copy.travel = still ? 1 : Math.min(1, copy.travel + dt / 0.95);
      } else {
        copy.size = still ? 0 : Math.max(0, copy.size - dt * 5);
        if (copy.size === 0) copy.travel = 0;
      }
      const rest = this.levelInNextWeek(i);
      copy.level = still || copy.travel < 0.05 ? rest : damp(copy.level, rest, 9, dt);
      const t = smooth(copy.travel);
      // Out over the top of one pane, and down into the other.
      const arc = Math.sin(Math.PI * copy.travel) * (PANE_H + 0.35 - level(Math.max(fromBottom, copy.level)));
      copy.mesh.visible = copy.size * share > 0.01;
      copy.mesh.scale.setScalar(copy.size * smooth(MathUtils.clamp(share * 2.2 - 1, 0, 1)));
      copy.mesh.position.set(
        MathUtils.lerp(here.now.x, there.now.x, t),
        MathUtils.lerp(level(fromBottom), level(copy.level), t) + arc + there.lift * t,
        MathUtils.lerp(here.now.z, there.now.z, t),
      );
    });
  }

  private moveMonth(dt: number) {
    const { month } = this;
    const { still } = this.options;
    const share = this.share(MONTH);
    month.group.visible = share > 0.02;
    if (!month.group.visible) return;

    if (share !== month.grown) {
      month.grown = share;
      month.cells.forEach((cell, i) => {
        const size = smooth(MathUtils.clamp(share * 2.1 - 0.35 - cell.delay, 0, 1));
        this.dummy.position.set(cell.x, cell.y, (1 - size) * -1.4);
        this.dummy.rotation.set(0, (1 - size) * 1.2, 0);
        this.dummy.scale.setScalar(Math.max(size, 0.0001));
        this.dummy.updateMatrix();
        month.tiles.forEach(tiles => tiles.setMatrixAt(i, this.dummy.matrix));
      });
      month.tiles.forEach(tiles => (tiles.instanceMatrix.needsUpdate = true));
      const late = smooth(MathUtils.clamp(share * 3 - 2, 0, 1));
      month.numbers.opacity = late;
      month.events.forEach(mesh => mesh.scale.setScalar(Math.max(late, 0.0001)));
      month.todayTile.scale.setScalar(Math.max(smooth(MathUtils.clamp(share * 2 - 0.8, 0, 1)) * 1.2, 0.0001));
    }

    // Two events side by side, or bumping into each other at the same time.
    const { clash } = this.state;
    month.gap = still ? (clash ? 0 : 1) : damp(month.gap, clash ? 0 : 1, 9, dt);
    const bump = clash && !still ? Math.sin(this.time * 16) * 0.012 * (1 - month.gap) : 0;
    const apart = MathUtils.lerp(0.09, 0.22, month.gap);
    month.pair[0].position.x = bump - apart;
    month.pair[1].position.x = bump + apart;
    month.pair[1].position.z = TILE_D / 2 + 0.08 + (1 - month.gap) * 0.05;
  }

  private placeCamera() {
    const [a, b, raw] = this.between();
    const t = smooth(raw);
    const mix = (key: 'around' | 'above' | 'sunX') => MathUtils.lerp(a[key], b[key], t);
    const pixelsPerUnit = Math.exp(MathUtils.lerp(Math.log(a.pixelsPerUnit), Math.log(b.pixelsPerUnit), t));
    // Between two chapters the camera swings out to one side, then settles.
    const swing = Math.sin(Math.PI * raw) * (Math.floor(this.at) % 2 ? -0.3 : 0.3);

    const settle = easeOut(this.intro);
    const around = mix('around') + swing + (1 - settle) * -0.42 + this.pointerEased.x * 0.07;
    const above = mix('above') + (1 - settle) * 0.1 + this.pointerEased.y * 0.03;
    const distance =
      (this.height / (2 * pixelsPerUnit * Math.tan(MathUtils.degToRad(FOV / 2)))) * (1 + (1 - settle) * 0.16);
    // Slide the picture so its middle lands in the middle of the stage.
    this.camera.setViewOffset(
      this.width, this.height,
      this.width / 2 - this.middle.x, this.height / 2 - this.middle.y,
      this.width, this.height,
    );
    this.camera.position.set(
      Math.sin(around) * Math.cos(above) * distance,
      CENTRE_Y + Math.sin(above) * distance,
      Math.cos(around) * Math.cos(above) * distance,
    );
    this.camera.lookAt(0, CENTRE_Y, 0);
    this.camera.updateMatrixWorld();

    const [skyX, skyY, size, shadow] = this.sky;
    const x = mix('sunX') + skyX - this.pointerEased.x * 0.35;
    const y = CENTRE_Y + skyY - this.pointerEased.y * 0.2;
    this.sun.position.set(x, y, -4.2);
    this.sun.scale.setScalar(size);
    this.sunShadow.visible = shadow > 0.02;
    this.sunShadow.position.set(x + size * 0.5, y + size * 0.28, -4.19);
    this.sunShadow.scale.setScalar(Math.max(size * shadow, 0.001));
  }

  /** If this device can't keep up, make the picture cheaper, one step at a time. */
  private watchSpeed(elapsed: number) {
    if (elapsed > 250) return;
    this.frames += 1;
    if (this.frames <= 20) return;
    this.frameTotal += elapsed;
    if (this.frames < 70) return;
    const average = this.frameTotal / 50;
    this.frames = 20;
    this.frameTotal = 0;
    if (average < 27) return;
    if (this.pixelRatio > 1) {
      this.setPixelRatio(1);
    } else if (this.quality === 'full') {
      this.quality = 'lite';
      this.showGlass(false);
    } else if (this.pixelRatio > 0.75) {
      this.setPixelRatio(0.75);
    }
  }

  private setPixelRatio(next: number) {
    this.motes.material.uniforms.uScale.value *= next / this.pixelRatio;
    this.pixelRatio = next;
    this.renderer.setPixelRatio(next);
    this.renderer.setSize(this.width, this.height, false);
  }

  /** For the local checks: which version is on screen. */
  get detail() {
    return { quality: this.quality, pixelRatio: this.pixelRatio };
  }

  private readonly handlePointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const box = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    this.pointerActive = Math.abs(this.pointer.y) <= 1;
    if (!this.pointerActive) this.pointer.set(0, 0);
  };

  private readonly handlePointerLeave = () => {
    this.pointerActive = false;
    this.pointer.set(0, 0);
  };

  private readonly handleLost = (event: Event) => {
    event.preventDefault();
    this.stop();
    this.options.onFail();
  };
}
