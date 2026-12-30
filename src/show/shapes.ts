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

export const FINALE_RING = { cx: 0, cy: 4.05, cz: 0, R: 1.86, sy: 0.62, cz2: 0.79 };
export const ECLIPSE = { cx: 0, cy: 3.75, R: 0.95 };
export const MOON = { cx: 0.55, cy: 3.3 };
export const VORTEX_CENTER: [number, number, number] = [0, 3.3, 0];
export const SINGULARITY: [number, number, number] = [0, 3.45, 0];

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

export function buildShapeLayers(): Float32Array[] {
  const N = SHAPE_COUNT;
  const layers: Float32Array[] = [];
  const make = (seed: number, fn: (i: number, rnd: () => number, o: Float32Array, idx: number) => void) => {
    const arr = new Float32Array(N * 4);
    const rnd = mulberry32(seed);
    for (let i = 0; i < N; i++) fn(i, rnd, arr, i * 4);
    return arr;
  };
  const put = (o: Float32Array, idx: number, x: number, y: number, z: number) => {
    o[idx] = x; o[idx + 1] = y; o[idx + 2] = z; o[idx + 3] = 0;
  };

  // 0 dust — ambient cloud of embers
  layers.push(make(101, (i, rnd, o, idx) => {
    const r = 0.3 + Math.pow(rnd(), 0.55) * 2.35;
    const th = rnd() * Math.PI * 2, c = rnd() * 2 - 1, s = Math.sqrt(Math.max(0, 1 - c * c));
    put(o, idx, r * s * Math.cos(th) * 1.12, 3.35 + r * c * 0.95, r * s * Math.sin(th) * 0.65);
  }));

  // 1 orbit — Artemis free-return loop around the Moon
  layers.push(make(102, (i, rnd, o, idx) => {
    const a = rnd() * Math.PI * 2;
    const rr = 1.78 + gauss(rnd) * 0.035;
    const z0 = Math.sin(a) * rr;
    put(o, idx, MOON.cx + Math.cos(a) * rr, MOON.cy + z0 * 0.30 + gauss(rnd) * 0.02, z0 * 0.52 - 0.2);
  }));

  // 2 ring48 — a tilted stadium ring for the World Cup act
  layers.push(make(103, (i, rnd, o, idx) => {
    const a = rnd() * Math.PI * 2;
    const rr = 1.5 + gauss(rnd) * 0.04;
    const z0 = Math.sin(a) * rr;
    put(o, idx, Math.cos(a) * rr, 3.5 + z0 * 0.44, z0 * 0.9 - 0.1);
  }));

  // 3 text48
  layers.push(textToWorld('48', {
    family: '"Bodoni Moda", Didot, "Times New Roman", serif', weight: 500, cx: 0, cy: 3.42, maxW: 2.1, maxH: 1.55, depth: 0.05,
  }, N, 104));

  // 4 eclipseRim — ring of light hugging the eclipse disc
  layers.push(make(105, (i, rnd, o, idx) => {
    let a = rnd() * Math.PI * 2;
    // uneven density: bunches into 4–5 streamers instead of a perfectly even lace ring
    a += 0.30 * Math.sin(a * 5.0 + 0.7) + 0.14 * Math.sin(a * 2.0 + 2.1);
    const streak = Math.pow(0.5 + 0.5 * Math.sin(a * 5.0 + 0.7), 2.0);
    const halo = rnd() < 0.06 + 0.2 * streak;
    const R = ECLIPSE.R * (halo ? 1.07 + Math.pow(rnd(), 1.5) * (0.1 + 0.22 * streak) : 1.015 + gauss(rnd) * 0.012);
    put(o, idx, ECLIPSE.cx + Math.cos(a) * R, ECLIPSE.cy + Math.sin(a) * R, gauss(rnd) * 0.03);
  }));

  // 5 beamLine — Voyager beam materialized from points
  layers.push(make(106, (i, rnd, o, idx) => {
    put(o, idx, -0.55 + gauss(rnd) * 0.018, 0.25 + rnd() * 5.2, gauss(rnd) * 0.015);
  }));

  // 6 vortex — three-armed spiral disk
  layers.push(make(107, (i, rnd, o, idx) => {
    if (rnd() < 0.14) {
      const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 1.5) * 0.35;
      put(o, idx, Math.cos(a) * r, VORTEX_CENTER[1] + Math.sin(a) * r * 0.36, Math.sin(a) * r * 0.8);
      return;
    }
    const arm = i % 3;
    const t = Math.pow(rnd(), 0.85);
    const r = 0.14 + t * 1.72;
    const a = arm * Math.PI * 2 / 3 + t * 5.7 + gauss(rnd) * 0.16;
    const z0 = Math.sin(a) * r;
    put(o, idx, Math.cos(a) * r, VORTEX_CENTER[1] + z0 * 0.34 + gauss(rnd) * 0.035, z0 * 0.84 + gauss(rnd) * 0.1);
  }));

  // 7 zeros — Riemann critical line with glowing zero nodes
  const zeroHeights = [1.22, 1.6, 1.98, 2.34, 2.69, 3.02, 3.34, 3.66, 3.97, 4.28, 4.59, 4.9, 5.2, 5.46];
  layers.push(make(108, (i, rnd, o, idx) => {
    const mode = rnd();
    const nodeIdx = Math.floor(rnd() * zeroHeights.length);
    const ny = zeroHeights[nodeIdx];
    if (mode < 0.60) {
      // orbs of light at each zero
      const u = rnd() * Math.PI * 2, c = rnd() * 2 - 1, s = Math.sqrt(Math.max(0, 1 - c * c));
      const r = 0.046 * Math.pow(rnd(), 0.5);
      put(o, idx, s * Math.cos(u) * r, ny + c * r, s * Math.sin(u) * r * 0.8);
    } else if (mode < 0.70) {
      // short horizontal constellation ticks
      const dir = nodeIdx % 2 === 0 ? 1 : -1;
      const len = 0.1 + (1 - nodeIdx / zeroHeights.length) * 0.2;
      put(o, idx, dir * rnd() * len + gauss(rnd) * 0.008, ny + gauss(rnd) * 0.012, gauss(rnd) * 0.02);
    } else if (mode < 0.985) {
      // woven zero lattice: two crossing strands between adjacent zeros
      const k = Math.min(zeroHeights.length - 2, Math.floor(rnd() * (zeroHeights.length - 1)));
      const y0 = zeroHeights[k], y1 = zeroHeights[k + 1];
      const t = rnd();
      const strand = i % 2 === 0 ? 1 : -1;
      const amp = 0.24 * Math.sin(t * Math.PI) * (0.85 + 0.15 * Math.sin(k * 1.7));
      put(o, idx, strand * amp + gauss(rnd) * 0.022, y0 + (y1 - y0) * t + gauss(rnd) * 0.012, gauss(rnd) * 0.025);
    } else {
      // faint critical line
      put(o, idx, gauss(rnd) * 0.026, 1.1 + rnd() * 4.45, gauss(rnd) * 0.02);
    }
  }));

  // 8 text2027 — the hero numeral
  layers.push(textToWorld('2027', {
    family: '"Bodoni Moda", Didot, "Times New Roman", serif', weight: 500, cx: 0, cy: 4.42, maxW: 3.95, maxH: 1.22, depth: 0.06,
  }, N, 109));

  // 9 name placeholder
  layers.push(textToWorld('新年快乐', {
    family: '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif', weight: 600, cx: 0, cy: 3.2, maxW: 2.7, maxH: 0.58, depth: 0.04,
  }, N, 110));

  // 10 blessing placeholder
  layers.push(textToWorld('愿新岁 · 光向你而来', {
    family: '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif', weight: 500, cx: 0, cy: 2.62, maxW: 2.95, maxH: 0.3, depth: 0.03,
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

  // 14 probe — a small Voyager silhouette: dish, feed, bus and booms
  layers.push(make(115, (i, rnd, o, idx) => {
    const cx = 0.05, cy = 2.28;
    const mode = rnd();
    let x = 0, y = 0;
    if (mode < 0.42) {
      const a = rnd() * Math.PI * 2;
      const rr = rnd() < 0.55 ? 0.24 : (rnd() < 0.5 ? 0.155 : 0.075);
      const jr = rr + gauss(rnd) * 0.007;
      x = Math.cos(a) * jr; y = 0.1 + Math.sin(a) * jr * 0.82;
    } else if (mode < 0.55) {
      const angs = [0.5, 2.6, 4.7];
      const a = angs[i % 3];
      const t = rnd();
      const px = Math.cos(a) * 0.22, py = 0.1 + Math.sin(a) * 0.18;
      x = px * (1 - t) + gauss(rnd) * 0.005; y = py * (1 - t) + 0.28 * t;
    } else if (mode < 0.72) {
      if (rnd() < 0.75) { x = (rnd() - 0.5) * 0.16; y = -0.1 + (rnd() - 0.5) * 0.12; }
      else { const a = rnd() * 6.283; x = Math.cos(a) * 0.03; y = 0.29 + Math.sin(a) * 0.03; }
    } else if (mode < 0.9) {
      const t = rnd();
      x = -0.45 * t + gauss(rnd) * 0.006; y = -0.06 - 0.34 * t + gauss(rnd) * 0.006;
      if (t > 0.86) { y += (rnd() - 0.5) * 0.09; x += (rnd() - 0.5) * 0.02; }
    } else {
      const t = rnd();
      x = 0.08 + 0.34 * t; y = -0.13 - 0.08 * t + gauss(rnd) * 0.006;
      if (t > 0.8) { y += (rnd() - 0.5) * 0.1; }
    }
    put(o, idx, cx + x, cy + y, gauss(rnd) * 0.03);
  }));

  return layers;
}

export function buildDefaultTextLayers() {
  const nameDefault = SHAPE_NAMES.indexOf('name');
  const blessingDefault = SHAPE_NAMES.indexOf('blessing');
  return { nameDefault, blessingDefault };
}
