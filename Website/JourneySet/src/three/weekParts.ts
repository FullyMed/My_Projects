import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  InstancedMesh,
  MathUtils,
  Object3D,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { Material } from 'three';

/** The pieces the 3D week is made of: beads, glass, light, words and colours. */

export const PANE_W = 0.94;
export const PANE_H = 3.3;
export const PANE_D = 0.34;
export const BEAD_R = 0.098;

export const damp = (from: number, to: number, speed: number, dt: number) =>
  MathUtils.lerp(from, to, 1 - Math.exp(-speed * dt));

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/** Where bead `i` comes to rest: rows of four and three, like stacked fruit. */
const beadSlot = (i: number) => {
  const pair = Math.floor(i / 7);
  const inPair = i % 7;
  const odd = inPair >= 4;
  const row = pair * 2 + (odd ? 1 : 0);
  const col = odd ? inPair - 4 : inPair;
  return {
    x: (col - (odd ? 1 : 1.5)) * BEAD_R * 2.02,
    y: 0.06 + BEAD_R + row * BEAD_R * 1.74,
    z: (i % 2 ? 1 : -1) * 0.035,
  };
};

type BeadState = 'hidden' | 'falling' | 'resting' | 'leaving';

export class BeadColumn {
  readonly mesh: InstancedMesh;
  private readonly beads: { x: number; y: number; z: number; rest: number; v: number; wait: number; scale: number; state: BeadState }[];
  private readonly dummy = new Object3D();
  private count = 0;
  private moving = true;

  constructor(geometry: BufferGeometry, material: Material, capacity: number) {
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.beads = Array.from({ length: capacity }, (_, i) => {
      const slot = beadSlot(i);
      return { ...slot, rest: slot.y, v: 0, wait: 0, scale: 0, state: 'hidden' as BeadState };
    });
  }

  setCount(next: number, instant: boolean, delay = 0) {
    if (next === this.count) return;
    const gap = Math.min(0.045, 1.1 / Math.abs(next - this.count));
    for (let i = this.count; i < next; i++) {
      const bead = this.beads[i];
      if (instant) {
        Object.assign(bead, { y: bead.rest, scale: 1, state: 'resting' });
      } else {
        const order = i - this.count;
        Object.assign(bead, {
          y: PANE_H + 0.5 + Math.random() * 0.4,
          v: 0,
          scale: 1,
          wait: delay + order * gap,
          state: 'falling',
        });
      }
    }
    for (let i = next; i < this.count; i++) {
      Object.assign(this.beads[i], instant ? { scale: 0, state: 'hidden' } : { v: 2, state: 'leaving' });
    }
    this.count = next;
    this.moving = true;
  }

  update(dt: number) {
    if (!this.moving) return;
    this.moving = false;
    this.beads.forEach((bead, i) => {
      if (bead.state === 'falling') {
        this.moving = true;
        if (bead.wait > 0) {
          bead.wait -= dt;
        } else {
          bead.v -= 15 * dt;
          bead.y += bead.v * dt;
          if (bead.y <= bead.rest) {
            bead.y = bead.rest;
            bead.v = -bead.v * 0.24;
            if (bead.v < 0.35) bead.state = 'resting';
          }
        }
      } else if (bead.state === 'leaving') {
        this.moving = true;
        bead.y += bead.v * dt;
        bead.scale = Math.max(0, bead.scale - dt * 4);
        if (bead.scale === 0) bead.state = 'hidden';
      }
      const waiting = bead.state === 'falling' && bead.wait > 0;
      this.dummy.position.set(bead.x, bead.y, bead.z);
      this.dummy.scale.setScalar(waiting ? 0 : bead.scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** The theme's colours, eased from one theme to the next. */
export const COLOUR_NAMES = ['bg', 'ink', 'sun', 'glass', 'glow', 'lit', 'goal', 'task'] as const;
export type ColourName = (typeof COLOUR_NAMES)[number];
export type Palette = Record<ColourName, Color>;

/**
 * Where the disc hangs in each theme: x and y from the middle of the week, its
 * size, and how much of it is in shadow (Dark has a crescent moon).
 */
export type Sky = [x: number, y: number, size: number, shadow: number];

export const readSky = (): Sky =>
  getComputedStyle(document.documentElement).getPropertyValue('--land-sky').trim().split(/\s+/).map(Number) as Sky;

export const readPalette = (): Palette => {
  const css = getComputedStyle(document.documentElement);
  const read = (name: ColourName) => {
    const [r, g, b] = css.getPropertyValue(`--land-${name}`).trim().split(/\s+/).map(Number);
    return new Color().setRGB((r || 0) / 255, (g || 0) / 255, (b || 0) / 255, SRGBColorSpace);
  };
  return Object.fromEntries(COLOUR_NAMES.map(n => [n, read(n)])) as Palette;
};

export const LABEL_FONT = "'Funnel Display', 'Plus Jakarta Sans', sans-serif";

// On the graphics card, Chrome sometimes drew these with a piece of a letter missing.
const drawOnCpu = (canvas: HTMLCanvasElement) =>
  canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null;

/** White words on a clear card, coloured by the material that shows them. */
export const wordTexture = (word: string, largest = 96) => {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 128;
  const ctx = drawOnCpu(canvas);
  if (ctx) {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = largest;
    do {
      ctx.font = `800 ${size}px ${LABEL_FONT}`;
      size -= 4;
    } while (ctx.measureText(word).width > 312 && size > 30);
    ctx.fillText(word, 192, 68);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

/**
 * Every number of a month in one picture, with the day names on top. The
 * number of the day at `skip` is left out, because its tile is lit.
 */
export const monthTexture = (names: string[], firstCell: number, days: number, rows: number, skip: number) => {
  const cell = 144;
  const canvas = document.createElement('canvas');
  canvas.width = cell * 7;
  canvas.height = cell * (rows + 1);
  const ctx = drawOnCpu(canvas);
  if (ctx) {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 44px ${LABEL_FONT}`;
    names.forEach((name, i) => ctx.fillText(name, (i + 0.5) * cell, cell * 0.62));
    ctx.font = `800 56px ${LABEL_FONT}`;
    for (let day = 1; day <= days; day++) {
      const at = firstCell + day - 1;
      if (day !== skip) ctx.fillText(String(day), ((at % 7) + 0.5) * cell, (Math.floor(at / 7) + 1.36) * cell);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

/**
 * The lit edges and the reflection on a pane. On weak devices `uBase` also
 * gives it a body, and it's the whole glass; otherwise it sits on real glass.
 */
export const shellGlass = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTint: { value: new Color() }, uShine: { value: new Color() }, uBase: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vLocal;
      void main() {
        vec4 mv = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          mv = instanceMatrix * mv;
          n = mat3(instanceMatrix) * n;
        #endif
        mv = modelViewMatrix * mv;
        vNormal = normalize(normalMatrix * n);
        vView = normalize(-mv.xyz);
        vLocal = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform vec3 uShine;
      uniform float uBase;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vLocal;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 1.8);
        float slope = vLocal.x * 0.9 + vLocal.y * 0.35;
        float streak = smoothstep(0.17, 0.15, abs(slope - 0.5)) * 0.2 + smoothstep(0.05, 0.03, abs(slope - 0.18)) * 0.2;
        float light = clamp(edge + streak, 0.0, 1.0);
        gl_FragColor = vec4(mix(uTint, uShine, light), uBase + light * 0.72);
        #include <colorspace_fragment>
      }`,
  });

/** Light that has come through a pane and lies on the floor in front of it. */
export const floorLight = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uColor: { value: new Color() }, uStrength: { value: 0.5 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        float side = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        gl_FragColor = vec4(uColor, pow(1.0 - vUv.y, 1.7) * side * uStrength);
        #include <colorspace_fragment>
      }`,
  });

export const floorGeometry = (length: number, slant: number) => {
  const w = PANE_W / 2 - 0.02;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-w, 0, 0, w, 0, 0, w + slant, 0, length, -w + slant, 0, length]), 3),
  );
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  return geometry;
};

export const buildMotes = (count: number) => {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 8;
    positions[i * 3 + 1] = Math.random() * 4.2;
    positions[i * 3 + 2] = -2.6 + Math.random() * 4.6;
    seeds[i] = Math.random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  // Drawn as solid dots, not see-through ones, so the glass can bend them.
  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 1 },
      uPointer: { value: new Vector3(99, 99, 0) },
      uColor: { value: new Color() },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uScale;
      uniform vec3 uPointer;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * (0.06 + aSeed * 0.13), 4.2);
        float fade = smoothstep(0.0, 0.5, p.y) * smoothstep(4.2, 3.4, p.y);
        p.x += sin(uTime * 0.35 + aSeed * 40.0) * 0.22;
        vec2 away = p.xy - uPointer.xy;
        float d = length(away);
        p.xy += normalize(away + 0.0001) * smoothstep(1.7, 0.0, d) * 0.75;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.016 + aSeed * aSeed * 0.036) * fade * uScale / -mv.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        if (length(gl_PointCoord - 0.5) > 0.5) discard;
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return { points, material };
};
