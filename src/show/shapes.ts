import { tr } from '../i18n/ui';
import { mulberry32 } from '../engine/math';

export const SHAPE_SIZE = 256;
export const SHAPE_COUNT = SHAPE_SIZE * SHAPE_SIZE;

export const SHAPE_NAMES = [
  'dust', 'orbit', 'ring48', 'text48', 'eclipseRim', 'beamLine', 'vortex', 'zeros',
  'text2027', 'name', 'blessing', 'heart', 'ringBand', 'shock', 'probe',
] as const;
export type ShapeName = (typeof SHAPE_NAMES)[number];
export const SHAPE_INDEX: Record<ShapeName, number> = Object.fromEntries(
  SHAPE_NAMES.map((n, i) => [n, i]),
) as Record<ShapeName, number>;
export const SHAPE_LAYERS = SHAPE_NAMES.length;

export const FINALE_RING = { cx: 0, cy: 4.42, cz: 0, R: 2.03, sy: 0.46, cz2: 0.38 };
export const ECLIPSE = { cx: 0, cy: 3.51, R: 0.99 };
export const MOON = { cx: 0.52, cy: 3.36 };
export const VORTEX_CENTER: [number, number, number] = [0, 3.3, 0];
export const SINGULARITY: [number, number, number] = [0, 3.45, 0];

export const ARTEMIS_EARTH: [number, number] = [-1.28, 4.55];

// The moving spacecraft, its ribbon and the star map share both Bézier legs.
export function artemisPath(returning: boolean, t: number): [number, number] {
  const u = 1 - t;
  const a = u ** 3, b = 3 * u * u * t, c = 3 * u * t * t, d = t ** 3;
  const [x, y] = ARTEMIS_EARTH;
  return returning
    ? [a * 1.76 + b * 1.24 - c * 1.95 + d * x, a * 3.16 + b * 1.67 + c * 2.57 + d * y]
    : [a * x - b * 0.46 + c * 1.14 + d * 1.67, a * y + b * 2.96 + c * 3.37 + d * 3.94];
}

// Artistic heights in scene units, not a numerical scale.
export const ZERO_HEIGHTS = [1.19, 1.64, 2.00, 2.39, 2.71, 3.04, 3.39, 3.65, 4.01, 4.27, 4.58, 4.88, 5.10, 5.43];
export const VOYAGER_X = -0.87;
export const PROBE = { x: 0.43, y: 3.48 };

const gauss = (rnd: () => number) => {
  const u = Math.max(1e-6, rnd()), v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

export interface TextOpts {
  family: string;
  weight: number;
  cx: number;
  cy: number;
  maxW: number;
  maxH: number;
  depth?: number;
}

export function textToWorld(text: string, opts: TextOpts, count = SHAPE_COUNT, seed = 7): Float32Array {
  const out = new Float32Array(count * 4);
  const clean = (text || '').trim();
  if (!clean) return out;
  const W = 1024, H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let px = 260;
  ctx.font = `${opts.weight} ${px}px ${opts.family}`;
  let tw = ctx.measureText(clean).width || 1;
  let th = px;
  const fit = Math.min(930 / Math.max(tw, 1), 310 / th, 1.15);
  px = Math.max(18, px * fit);
  ctx.font = `${opts.weight} ${px}px ${opts.family}`;
  // shrink further if glyphs still overflow measure
  const m2 = ctx.measureText(clean);
  const w2 = m2.width || 1;
  if (w2 > 940) { ctx.font = `${opts.weight} ${px * (940 / w2)}px ${opts.family}`; }
  ctx.fillText(clean, W / 2, H / 2);
  const img = ctx.getImageData(0, 0, W, H).data;
  const xs: number[] = [], ys: number[] = [];
  let minX = W, maxX = 0, minY = H, maxY = 0;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (img[(y * W + x) * 4 + 3] > 140) {
        xs.push(x); ys.push(y);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (!xs.length) return out;
  const rnd = mulberry32(seed);
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
  const k = Math.min(opts.maxW / bw, opts.maxH / bh);
  const bcx = (minX + maxX) / 2, bcy = (minY + maxY) / 2;
  const depth = opts.depth ?? 0.045;
  for (let i = 0; i < count; i++) {
    const j = Math.floor(rnd() * xs.length);
    const x = xs[j] + (rnd() - 0.5) * 1.5;
    const y = ys[j] + (rnd() - 0.5) * 1.5;
    out[i * 4] = opts.cx + (x - bcx) * k;
    out[i * 4 + 1] = opts.cy - (y - bcy) * k;
    out[i * 4 + 2] = (rnd() * 2 - 1) * depth;
    out[i * 4 + 3] = 0;
  }
  return out;
}

const make = (seed: number, fn: (i: number, rnd: () => number, o: Float32Array, idx: number) => void) => {
  const arr = new Float32Array(SHAPE_COUNT * 4);
  const rnd = mulberry32(seed);
  for (let i = 0; i < SHAPE_COUNT; i++) fn(i, rnd, arr, i * 4);
  return arr;
};
const put = (o: Float32Array, idx: number, x: number, y: number, z: number) => {
  o[idx] = x; o[idx + 1] = y; o[idx + 2] = z; o[idx + 3] = 0;
};


// The first eight layers are independent of the DOM and loaded fonts.
export function buildActShapes(): Float32Array[] {
  const layers: Float32Array[] = [];
  // 0 dust — ambient cloud of embers
  layers.push(make(101, (i, rnd, o, idx) => {
    const r = 0.3 + Math.pow(rnd(), 0.55) * 2.35;
    const th = rnd() * Math.PI * 2, c = rnd() * 2 - 1, s = Math.sqrt(Math.max(0, 1 - c * c));
    put(o, idx, r * s * Math.cos(th) * 1.12, 3.35 + r * c * 0.95, r * s * Math.sin(th) * 0.65);
  }));

  // 1 orbit — a fine line and a sparse veil of silver along the two legs.
  layers.push(make(102, (i, rnd, o, idx) => {
    const [x, y] = artemisPath(i % 2 === 0, rnd());
    const spread = rnd() < 0.33 ? 0.005 : 0.03 + rnd() * 0.16;
    put(o, idx, x + gauss(rnd) * spread, y + gauss(rnd) * spread, gauss(rnd) * spread);
    o[idx + 3] = spread < 0.01 ? 0.32 : -0.38;
  }));

  // 2 ring48 — forty-eight floodlights on the lip of a banked stadium.
  layers.push(make(103, (i, rnd, o, idx) => {
    const bay = i % 48;
    const light = rnd() < 0.18;
    const a = (bay + (light ? 0.033 * gauss(rnd) : rnd() * 0.86)) * Math.PI / 24;
    const tier = light ? 0 : 1 + Math.floor(rnd() * 4);
    const r = 1.75 - tier * 0.053 + 0.008 * gauss(rnd);
    const z = Math.sin(a) * r;
    put(o, idx, Math.cos(a) * r, 3.46 + z * 0.71, -z * 0.64);
    o[idx + 3] = light ? 0.63 : -0.96 / (1 + tier * 0.3);
  }));

  // 3 text48 — cut the counters and crossbar ourselves. A very fine
  // display face lost the crossbar of the 4 in the sparse particle pass.
  const scoreboard: number[] = [];
  for (let row = -72; row <= 72; row++) {
    for (let col = -110; col <= 110; col++) {
      const x = col / 100, y = row / 100;
      const stem = x >= -0.48 && x <= -0.26;
      const bar = x >= -1.06 && x <= -0.07 && y >= -0.30 && y <= -0.16;
      const slant = y >= -0.16 && Math.abs(x + 0.89 - y * 0.65) < 0.083;
      const foot = x >= -0.62 && x <= -0.13 && y <= -0.64;
      const height = y > 0 ? 0.35 : -0.35;
      const u = x - 0.55, v = y - height;
      const outer = (u / (y > 0 ? 0.44 : 0.49)) ** 2 + (v / 0.38) ** 2;
      const inner = (u / (y > 0 ? 0.23 : 0.26)) ** 2 + (v / 0.26) ** 2;
      if (stem || bar || slant || foot || (outer < 1 && inner > 1)) scoreboard.push(x, y);
    }
  }
  layers.push(make(104, (i, rnd, o, idx) => {
    const j = Math.floor(rnd() * scoreboard.length / 2) * 2;
    put(o, idx, scoreboard[j] + 0.01 * rnd(), 3.42 + scoreboard[j + 1] + 0.01 * rnd(), (rnd() - 0.5) * 0.08);
  }));

  // 4 eclipseRim — pinpoints gather in the same four plumes as the corona.
  const axes = [0.47, 3.64, 2.14, -1.45];
  layers.push(make(105, (i, rnd, o, idx) => {
    const axis = Math.floor(rnd() ** 1.55 * axes.length);
    const t = rnd();
    const a = axes[axis] + gauss(rnd) * 0.21 * (1.0 - t * 0.65);
    const r = ECLIPSE.R + 0.012 + t * t * (0.85 - axis * 0.14);
    put(o, idx, ECLIPSE.cx + Math.cos(a) * r, ECLIPSE.cy + Math.sin(a) * r, gauss(rnd) * 0.03);
  }));

  // 5 beamLine — twenty-four broken ticks around the transmission.
  layers.push(make(106, (i, rnd, o, idx) => {
    const k = i % 24 + 1;
    const major = k % 4 === 0;
    const length = major ? 0.26 : 0.085;
    put(o, idx, VOYAGER_X - 0.045 - rnd() * length, 0.54 + k * 0.19 + gauss(rnd) * 0.004, 0);
    o[idx + 3] = major ? 0.27 : -0.05;
  }));

  // 6 vortex — hollow eye, three sharp arms with diffuse outer edges.
  layers.push(make(107, (i, rnd, o, idx) => {
    const t = Math.sqrt(rnd());
    const r = 0.23 + t * 1.68;
    const a = (i % 3) * Math.PI * 2 / 3 + t * 5.7 + gauss(rnd) * 0.10;
    const z = Math.sin(a) * r;
    put(o, idx, Math.cos(a) * r, VORTEX_CENTER[1] + z * 0.52 + gauss(rnd) * 0.025, z * 0.79 + gauss(rnd) * 0.07);
    o[idx + 3] = rnd() > 0.91 ? 0.96 : -0.86;
  }));

  // 7 zeros — a hairline through fourteen gold nodes. Two ruled surfaces
  // fan out in perspective, leaving a dark channel on either side of the line.
  layers.push(make(108, (i, rnd, o, idx) => {
    const mode = rnd();
    const k = Math.floor(rnd() * ZERO_HEIGHTS.length);
    const y = ZERO_HEIGHTS[k];
    const side = i % 2 === 0 ? 1 : -1;
    if (mode < 0.09) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.029;
      put(o, idx, Math.cos(a) * r, y + Math.sin(a) * r, 0);
      o[idx + 3] = 0.42;
    } else if (mode < 0.21) {
      put(o, idx, gauss(rnd) * 0.003, 1.04 + rnd() * 4.55, 0);
      o[idx + 3] = 0.21;
    } else if (mode < 0.32) {
      put(o, idx, side * (0.07 + rnd() * 0.185), y + gauss(rnd) * 0.003, 0);
      o[idx + 3] = 0.28;
    } else {
      const t = Math.pow(rnd(), 1.13);
      const slope = (i % 4 < 2 ? 1 : -1);
      const extent = 1.02 - 0.101 * (y - 3.35) ** 2;
      const x = 0.26 + t * extent * (1.07 + 0.22 * Math.sin(y * 2.15 + slope));
      const bend = slope * t * (0.80 - 0.32 * Math.abs(y - 3.35));
      put(o, idx, side * x, y + bend + gauss(rnd) * 0.008, t * Math.cos(y * 2.3 + slope) * 0.45);
      o[idx + 3] = -1.38 * (1 - 0.83 * t);
    }
  }));

  return layers;
}

export function buildShapeLayers(): Float32Array[] {
  const N = SHAPE_COUNT;
  const layers = buildActShapes();
  // 8 text2027 — the hero numeral
  layers.push(textToWorld('2027', {
    family: '"Bodoni Moda", Didot, "Times New Roman", serif', weight: 500, cx: 0, cy: 4.42, maxW: 3.65, maxH: 1.16, depth: 0.06,
  }, N, 109));

  // 9 name placeholder
  layers.push(textToWorld(tr('新年快乐'), {
    family: '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif', weight: 600, cx: 0, cy: 3.04, maxW: 2.7, maxH: 0.48, depth: 0.04,
  }, N, 110));

  // 10 blessing placeholder
  layers.push(textToWorld(tr('愿我们，还能一起看烟花'), {
    family: '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif', weight: 500, cx: 0, cy: 2.49, maxW: 3.28, maxH: 0.25, depth: 0.03,
  }, N, 111));

  // 11 heart
  layers.push(make(112, (i, rnd, o, idx) => {
    const t = rnd() * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const s = 0.28 + 0.72 * Math.sqrt(rnd());
    put(o, idx, hx * 0.068 * s, 3.62 + hy * 0.068 * 0.95 * s, gauss(rnd) * 0.12);
  }));

  // 12 ringBand — shimmering orbit band around the finale
  layers.push(make(113, (i, rnd, o, idx) => {
    let a = rnd() * Math.PI * 2;
    for (let k = 0; k < 5; k++) {
      if (rnd() <= 0.46 + 0.46 * Math.sin(a * 2.0 + 0.8)) break;
      a = rnd() * Math.PI * 2;
    }
    const R = FINALE_RING.R + gauss(rnd) * (rnd() < 0.18 ? 0.095 : 0.022);
    put(o, idx,
      FINALE_RING.cx + Math.cos(a) * R,
      FINALE_RING.cy + Math.sin(a) * R * FINALE_RING.sy + gauss(rnd) * 0.018,
      FINALE_RING.cz + Math.sin(a) * R * FINALE_RING.cz2 + gauss(rnd) * 0.04);
  }));

  // 13 shock — spherical cloud for the singularity detonation
  layers.push(make(114, (i, rnd, o, idx) => {
    const u = rnd() * Math.PI * 2, c = rnd() * 2 - 1, s = Math.sqrt(Math.max(0, 1 - c * c));
    const r = 1.35 + gauss(rnd) * 0.28;
    put(o, idx, s * Math.cos(u) * r * 1.15, SINGULARITY[1] + c * r * 0.95, s * Math.sin(u) * r * 0.6);
  }));

  // 14 probe — rim, receiver and trusses, pitched back toward the signal.
  layers.push(make(115, (i, rnd, o, idx) => {
    const u = rnd();
    const sign = i % 2 === 0 ? -1 : 1;
    const mode = rnd();
    let x: number, y: number, weight: number;
    if (mode < 0.40) {
      const a = u * Math.PI * 2;
      const r = rnd() < 0.26 ? 1 : Math.sqrt(rnd());
      x = Math.cos(a) * r * 0.57;
      y = Math.sin(a) * r * 0.23 + r * r * 0.16;
      weight = r === 1 ? 0.42 : -0.68;
    } else if (mode < 0.57) {
      x = sign * u * 0.48;
      y = 0.56 - u * (i % 4 < 2 ? 0.48 : 0.32);
      weight = 0.26;
    } else if (mode < 0.72) {
      x = (u - 0.5) * 0.29;
      y = -0.24 + (rnd() - 0.5) * 0.18;
      weight = 0.41;
    } else {
      x = sign * u * (sign > 0 ? 0.84 : 1.12);
      y = -0.26 - u * (sign > 0 ? 0.26 : 0.14);
      y += (rnd() - 0.5) * (u > 0.84 ? 0.127 : 0.024);
      weight = u > 0.84 ? 0.33 : -0.34;
    }
    put(o, idx, PROBE.x + x * 0.90 - y * 0.44 + gauss(rnd) * 0.004,
      PROBE.y + x * 0.44 + y * 0.90 + gauss(rnd) * 0.004, gauss(rnd) * 0.025);
    o[idx + 3] = weight;
  }));

  return layers;
}

export function buildDefaultTextLayers() {
  const nameDefault = SHAPE_NAMES.indexOf('name');
  const blessingDefault = SHAPE_NAMES.indexOf('blessing');
  return { nameDefault, blessingDefault };
}
