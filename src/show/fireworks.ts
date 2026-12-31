import { type SparkSeed, type SparkSystem } from '../engine/sparks';
import { hexToLinear, mulberry32 } from '../engine/math';

export type ShellKind =
  | 'peony' | 'chrysanthemum' | 'willow' | 'ring' | 'palm' | 'crossette'
  | 'heart' | 'star' | 'spiral' | 'saturn' | 'doubleHelix' | 'butterfly';

export type SfxName = 'boom' | 'bigboom' | 'crackle' | 'shimmer' | 'pop' | 'fizz' | 'whoosh' | 'distant';

export interface ShellDef {
  kind: ShellKind;
  colors: string[];
  count?: number;
  scale?: number;
  life?: number;
  gravity?: number;
  drag?: number;
  turbulence?: number;
  stretch?: number;
  size?: number;
  glitter?: number;
  ringTilt?: number;
  ringRoll?: number;
  seed?: number;
  sfx?: SfxName | 'none';
  soundSize?: number;
  hollow?: number;
  flashStrength?: number;
  flat?: number;
  /** Group a chrysanthemum into loose sheaves of burning stars. */
  streamers?: number;
  /** Reduce the reach of streamers aimed down towards a caption. */
  lowerScale?: number;
  splitDelay?: number;
}

export interface FXEnv {
  sparks: SparkSystem;
  countScale: number;
  now: number;
  schedule: (delay: number, fn: () => void) => void;
  flash: (pos: [number, number, number], color: [number, number, number], size: number, strength: number) => void;
  sfx: (name: SfxName, opts?: { size?: number; pan?: number; pitch?: number }) => void;
}

const gauss = (r: () => number) => {
  const u = Math.max(1e-6, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

function pick<T>(arr: T[], r: () => number): T { return arr[Math.floor(r() * arr.length) % arr.length]; }

/** A bank of comets in a single upload. Angles are measured from the zenith.
 * The head, tail and falling grains share a trajectory, with the lighter
 * grains losing momentum first. Keep every arm when quality drops. */
export function fireFan(env: FXEnv, origin: [number, number, number], opts: {
  seed: number; colors: string[]; arms: number; axis: number; spread: number;
  speed: number; life: number; gravity: number; drag: number;
}) {
  const rand = mulberry32(opts.seed);
  const colors = opts.colors.map(hexToLinear);
  const grains = Math.round(15 * env.countScale);
  const [x, y, z] = origin;
  let vx = 0, vy = 0, vz = 0, mass = 1;
  let tint = colors[0];
  env.sparks.spawn(opts.arms * grains, (i, s) => {
    const head = i % grains === 0;
    if (head) {
      const theta = opts.axis + opts.spread * ((i / grains + .2 + .6 * rand()) / opts.arms - .5);
      const speed = opts.speed * (.84 + .28 * rand());
      vx = Math.sin(theta) * speed;
      vy = Math.cos(theta) * speed;
      vz = (rand() - .5) * speed * .67;
      mass = .88 + .23 * rand();
      tint = pick(colors, rand);
    }
    const u = head ? 1 : .29 + .7 * Math.sqrt(rand());
    const scatter = .019 + .13 * (1 - u);
    s.x = x; s.y = y; s.z = z;
    s.vx = vx * u + gauss(rand) * scatter;
    s.vy = vy * u + gauss(rand) * scatter;
    s.vz = vz * u + gauss(rand) * scatter;
    s.life = opts.life * (.86 + rand() * .28) * (head ? 1 : u ** 1.35);
    s.seed = rand(); s.cool = .78 + .24 * rand();
    s.size = head ? .019 : .006 + .0065 * rand();
    [s.r, s.g, s.b] = head ? colors[0] : tint;
    s.turb = .065 + .17 * rand(); s.buoy = 0;
    s.drag = opts.drag * mass * (1.18 - .18 * u);
    s.grav = opts.gravity * (.92 + .18 * rand());
    s.stretch = head ? .34 : .13 + .15 * rand();
  });
}

export function fireBurst(env: FXEnv, def: ShellDef, origin: [number, number, number] = [0, 3.6, 0]) {
  const seed = def.seed ?? ((Math.random() * 0xffffffff) >>> 0);
  const rand = mulberry32(seed);
  const colors = (def.colors.length ? def.colors : ['#FFE3B8']).map(hexToLinear);
  const R = 1.12 * (def.scale ?? 1);
  const drag = def.drag ?? 1.55;
  const gravity = def.gravity ?? 1.0;
  const baseLife = def.life ?? 2.35;
  const turb = def.turbulence ?? 0.34;
  const stretch = def.stretch ?? 0.15;
  const hollow = def.hollow ?? 0;
  const size0 = def.size ?? 0.011;
  const glitter = def.glitter ?? 0.12;
  const cs = env.countScale;
  const [ox, oy, oz] = origin;
  const kind = def.kind;
  const baseCount = def.count ?? 420;
  const n = Math.max(24, Math.floor(baseCount * cs));
  const v0 = R * drag * 1.02;
  const liveLife = baseLife * (0.88 + 0.22 * rand());

  // sound + flash
  const pan = Math.max(-0.85, Math.min(0.85, ox / 2.4));
  const soundSize = def.soundSize ?? Math.min(2.2, 0.55 + 0.5 * (def.scale ?? 1));
  if (def.sfx !== 'none') env.sfx(def.sfx ?? 'boom', { size: soundSize, pan });
  const flashMul = def.flashStrength ?? (hollow > 0 ? 0.14 : 1);
  env.flash([ox, oy, oz], colors[0], (1.9 * (def.scale ?? 1) + 0.7) * (hollow > 0 ? 0.55 : 1), 0.9 * flashMul);

  // helpers
  const putBase = (s: SparkSeed, px: number, py: number, pz: number, vx: number, vy: number, vz: number, col: [number, number, number]) => {
    s.x = px; s.y = py; s.z = pz;
    s.vx = vx; s.vy = vy; s.vz = vz;
    const lt = rand();
    let lifeMul = 1.0;
    let sizeMul = 1.0;
    if (lt < 0.1) { lifeMul = 0.62; sizeMul = 1.14; }
    else if (lt < 0.34) { lifeMul = 1.3; sizeMul = 0.82; }
    s.life = liveLife * lifeMul * (0.8 + 0.38 * rand());
    s.cool = 0.78 + 0.44 * rand();
    const big = rand() < glitter;
    s.size = size0 * sizeMul * (big ? 1.55 : 0.9 + 0.25 * rand());
    s.seed = rand();
    s.r = col[0]; s.g = col[1]; s.b = col[2];
    s.turb = turb * (0.55 + 0.9 * rand());
    s.drag = drag * (0.9 + 0.2 * rand());
    s.grav = gravity;
    s.buoy = 0;
    s.stretch = stretch * (0.6 + 0.6 * rand());
  };

  if (kind === 'chrysanthemum' && def.streamers) {
    // Each bundle has one direction, mass and colour. Powder grains shear off
    // behind its head, cool independently and bow in the prevailing wind.
    const arms = Array.from({ length: def.streamers }, (_, i) => {
      const a = (i + rand() * 0.63) * 2 * Math.PI / def.streamers!;
      const z = (rand() - 0.5) * 1.48 * (def.flat ?? 1);
      const v = v0 * (1.01 + rand() * 0.33) / Math.sqrt(1 + z * z);
      return { a, z, v, col: pick(colors, rand), mass: 0.85 + rand() * 0.3 };
    });
    env.sparks.spawn(n, (i, s) => {
      const arm = arms[i % arms.length];
      const head = i < arms.length;
      const u = head ? 1 : 0.33 + 0.66 * Math.sqrt(rand());
      const a = arm.a + gauss(rand) * (0.009 + 0.038 * (1 - u));
      const dx = Math.cos(a), dy = Math.sin(a);
      const reach = 1 + Math.min(dy, 0) * (1 - (def.lowerScale ?? 1));
      const speed = arm.v * u * reach;
      putBase(s, ox + dx * hollow, oy + dy * hollow, oz, dx * speed, dy * speed,
        speed * arm.z, head ? colors[1] ?? arm.col : arm.col);
      s.life *= reach * (head ? 1.16 : Math.pow(u, 1.7));
      s.size *= head ? 1.45 : 0.53 + 0.32 * rand();
      s.drag = drag * arm.mass * (1.09 - u * 0.17);
      s.stretch *= head ? 1.05 : 0.54;
      s.grav *= 0.8 + 0.4 * rand();
    });
  } else if (kind === 'peony' || kind === 'chrysanthemum') {
    const chrys = kind === 'chrysanthemum';
    const localLife = chrys ? baseLife * 1.28 : baseLife;
    const localV = chrys ? v0 * 0.94 : v0;
    const localDrag = chrys ? drag * 1.06 : drag;
    const flatMul = def.flat ?? 1.0;
    env.sparks.spawn(n + (chrys ? Math.floor(140 * cs) : 0), (i, s) => {
      const u = rand() * 2 - 1, th = rand() * Math.PI * 2, sq = Math.sqrt(Math.max(0, 1 - u * u));
      let dx = sq * Math.cos(th), dy = u, dz = sq * Math.sin(th) * flatMul;
      const dl0 = Math.hypot(dx, dy, dz) || 1; dx /= dl0; dy /= dl0; dz /= dl0;
      const slow = i % 29 === 0;
      const speed = localV * (slow ? 0.3 : 0.76 + 0.4 * rand());
      const r0 = hollow + (slow ? 0.02 : 0.05 + 0.1 * rand());
      putBase(s, ox + dx * r0, oy + dy * r0, oz + dz * r0 * 0.6, dx * speed, dy * speed, dz * speed, pick(colors, rand));
      if (slow) { s.life *= 1.45; s.size *= 0.82; s.drag *= 1.15; }
      s.life *= (localLife / baseLife) * (0.94 + 0.12 * rand());
      s.drag = localDrag * (0.92 + 0.16 * rand());
      if (chrys) { s.stretch = stretch * 1.15; s.turb = turb * 0.85 * (0.6 + 0.8 * rand()); }
    });
  } else if (kind === 'willow') {
    const localV = R * drag * 0.8;
    env.sparks.spawn(n + Math.floor(60 * cs), (i, s) => {
      // mostly upper hemisphere with gentle downward bias
      const u = rand() * 1.85 - 0.8, th = rand() * Math.PI * 2, sq = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u) * 0.75));
      const dx = sq * Math.cos(th), dy = Math.max(-0.5, u), dz = sq * Math.sin(th) * 0.85;
      const dl = Math.hypot(dx, dy, dz) || 1;
      const speed = localV * (0.76 + 0.4 * rand());
      const col = pick(colors, rand);
      const r0 = hollow + 0.05 + 0.06 * rand();
      putBase(s, ox + (dx / dl) * r0, oy + (dy / dl) * r0, oz + (dz / dl) * r0 * 0.5, (dx / dl) * speed, (dy / dl) * speed, (dz / dl) * speed, col);
      s.life *= 0.95 + 0.18 * rand();
      s.drag = drag * (0.92 + 0.14 * rand());
      s.grav = gravity * (0.9 + 0.2 * rand());
      s.stretch = Math.max(stretch, 0.12) * (0.8 + 0.4 * rand());
      s.turb = turb * 0.8 * (0.6 + 0.7 * rand());
      s.size = size0 * (rand() < 0.22 ? 1.5 : 0.85 + 0.3 * rand());
    });
  } else if (kind === 'ring') {
    const tilt = def.ringTilt ?? 0.35;
    const roll = def.ringRoll ?? 0.0;
    const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    const U = [cr, sr, 0];
    const V = [-sr * ct, cr * ct, st];
    const ringV = v0 * 1.02;
    const count = Math.max(140, Math.floor((def.count ?? 280) * 1.25 * cs));
    env.sparks.spawn(count, (i, s) => {
      const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.035;
      const ca = Math.cos(a), sa = Math.sin(a);
      const jitter = 0.93 + rand() * 0.13;
      const dx = U[0] * ca + V[0] * sa, dy = U[1] * ca + V[1] * sa, dz = U[2] * ca + V[2] * sa;
      const r0 = hollow + rand() * 0.03;
      putBase(s, ox + dx * r0, oy + dy * r0, oz + dz * r0, dx * ringV * jitter, dy * ringV * jitter, dz * ringV * jitter, pick(colors, rand));
      s.life *= 0.96 + 0.1 * rand();
      s.drag = drag * (0.95 + 0.1 * rand());
      s.turb = turb * 0.45;
      s.stretch = stretch * 0.9;
    });
  } else if (kind === 'palm') {
    const branches = Math.max(36, Math.floor((def.count ?? 78) * cs));
    const localV = v0 * 0.95;
    env.sparks.spawn(branches, (i, s) => {
      const a = rand() * Math.PI * 2;
      const u = 0.15 + rand() * 0.85;
      const sq = Math.sqrt(Math.max(0, 1 - u * u));
      const dx = sq * Math.cos(a) * 0.9, dy = u, dz = sq * Math.sin(a);
      const speed = localV * (0.72 + 0.32 * rand());
      putBase(s, ox, oy, oz, dx * speed, dy * speed, dz * speed, pick(colors, rand));
      s.life *= 1.02 + 0.14 * rand();
      s.size = size0 * 2.0;
      s.stretch = Math.max(0.07, stretch) * 1.2;
      s.turb = turb * 0.5;
      s.drag = drag * (0.95 + 0.1 * rand());
    });
    // fine sparks along branches
    const fine = Math.floor(180 * cs);
    env.sparks.spawn(fine, (i, s) => {
      const k = Math.floor(rand() * branches) / branches;
      void k;
      const a = rand() * Math.PI * 2;
      const u = -0.2 + rand() * 1.1;
      const sq = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(u)) ** 2));
      const sp = localV * (0.35 + 0.65 * rand());
      putBase(s, ox, oy, oz, sq * Math.cos(a) * sp, u * sp, sq * Math.sin(a) * sp, pick(colors, rand));
      s.size = size0 * 0.8;
      s.stretch = stretch * 0.7;
    });
  } else if (kind === 'crossette') {
    const stars = Math.max(12, Math.floor((def.count ?? 30) * cs));
    const localV = v0 * 0.86;
    const splitDelay = def.splitDelay ?? 0.54;
    const splitColor = def.colors.length > 1 ? hexToLinear(def.colors[1]) : [1, 0.95, 0.85] as [number, number, number];
    const k = drag;
    for (let i = 0; i < stars; i++) {
      const u = rand() * 2 - 1, th = rand() * Math.PI * 2, sq = Math.sqrt(Math.max(0, 1 - u * u));
      const dx = sq * Math.cos(th), dy = u, dz = sq * Math.sin(th) * 0.8;
      const speed = localV * (0.88 + 0.2 * rand());
      const vx = dx * speed, vy = dy * speed, vz = dz * speed;
      const col = pick(colors, rand);
      env.sparks.spawn(1, (_j, s) => {
        putBase(s, ox, oy, oz, vx, vy, vz, col);
        s.life = splitDelay;
        s.size = size0 * 2.1;
        s.stretch = 0.035;
        s.drag = drag;
      });
      const e = Math.exp(-k * splitDelay);
      const px = ox + (vx * (1 - e)) / k;
      const py = Math.max(0.15, oy + (vy * (1 - e)) / k - 0.5 * gravity * splitDelay * splitDelay);
      const pz = oz + (vz * (1 - e)) / k;
      env.schedule(splitDelay, () => {
        env.sparks.spawn(Math.max(14, Math.floor(22 * cs)), (_q, s2) => {
          const u2 = rand() * 2 - 1, th2 = rand() * Math.PI * 2, sq2 = Math.sqrt(Math.max(0, 1 - u2 * u2));
          const d2x = sq2 * Math.cos(th2), d2y = u2, d2z = sq2 * Math.sin(th2);
          const sp2 = 1.25 * (0.75 + 0.45 * rand());
          putBase(s2, px, py, pz, d2x * sp2, d2y * sp2, d2z * sp2, splitColor);
          s2.life = Math.min(1.25, splitDelay * 2.4) * (0.8 + 0.4 * rand());
          s2.size = size0 * 1.15;
          s2.stretch = 0.04;
        });
        env.flash([px, py, pz], splitColor, 0.45, 0.14);
        env.sfx('pop', { size: 0.35, pan: Math.max(-0.85, Math.min(0.85, px / 2.4)) });
      });
    }
  } else if (kind === 'heart') {
    const count = Math.max(100, Math.floor((def.count ?? 360) * cs));
    env.sparks.spawn(count, (i, s) => {
      const t = rand() * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      let dx = hx, dy = hy + 2.0, dz = gauss(rand) * 0.16;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const speed = v0 * (0.86 + 0.17 * rand());
      putBase(s, ox, oy, oz, dx * speed, dy * speed, dz * speed, pick(colors, rand));
      s.life = baseLife * (0.95 + 0.2 * rand());
      s.turb = turb * 0.3;
      s.stretch = stretch * 0.8;
    });
  } else if (kind === 'star') {
    const count = Math.max(100, Math.floor((def.count ?? 300) * cs));
    env.sparks.spawn(count, (i, s) => {
      const v = rand() * 10;
      const ka = Math.floor(v), kb = (ka + 1) % 10, f = v - ka;
      const angA = Math.PI / 2 + (ka * Math.PI) / 5, angB = Math.PI / 2 + (kb * Math.PI) / 5;
      const ra = ka % 2 === 0 ? 1.0 : 0.44, rb = kb % 2 === 0 ? 1.0 : 0.44;
      const ax = Math.cos(angA) * ra, ay = Math.sin(angA) * ra;
      const bx = Math.cos(angB) * rb, by = Math.sin(angB) * rb;
      const k = i % 3 === 0 ? 0.75 + 0.25 * rand() : 1.0;
      let dx = (ax + (bx - ax) * f) * k, dy = (ay + (by - ay) * f) * k;
      let dz = gauss(rand) * 0.08;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const speed = v0 * (0.9 + 0.12 * rand());
      putBase(s, ox, oy, oz, dx * speed, dy * speed, dz * speed, pick(colors, rand));
      s.life = baseLife * (0.95 + 0.2 * rand());
      s.turb = turb * 0.3;
      s.stretch = stretch * 0.8;
    });
  } else if (kind === 'spiral') {
    const count = Math.max(140, Math.floor((def.count ?? 420) * cs));
    const tilt = def.ringTilt ?? 0.5;
    const roll = def.ringRoll ?? 0.0;
    const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    const U = [cr, sr, 0];
    const V = [-sr * ct, cr * ct, st];
    const arms = 3;
    const turns = 1.55;
    env.sparks.spawn(count, (i, s) => {
      const t = (i + rand() * 1.5) / count;
      const a = t * Math.PI * 2 * turns * arms + gauss(rand) * 0.16;
      const rad = 0.12 + Math.pow(t, 0.72) * 1.0;
      const ca = Math.cos(a), sa = Math.sin(a);
      let dx = U[0] * ca + V[0] * sa, dy = U[1] * ca + V[1] * sa, dz = U[2] * ca + V[2] * sa;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const speed = v0 * rad * (0.9 + 0.14 * rand());
      putBase(s, ox + dx * 0.02, oy + dy * 0.02, oz + dz * 0.02, dx * speed, dy * speed, dz * speed, pick(colors, rand));
      s.life = baseLife * (0.9 + 0.25 * rand());
      s.turb = turb * 0.7;
      s.stretch = stretch * 0.9;
    });
  } else if (kind === 'saturn') {
    const tilt = def.ringTilt ?? 0.5;
    const roll = def.ringRoll ?? 0.25;
    const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    const U = [cr, sr, 0];
    const V = [-sr * ct, cr * ct, st];
    const count = Math.max(140, Math.floor((def.count ?? 440) * cs));
    const nRing = Math.floor(count * 0.38);
    const colB = def.colors[1] ? hexToLinear(def.colors[1]) : colors[0];
    env.sparks.spawn(count, (i, s) => {
      if (i < nRing) {
        const a = (i / nRing) * Math.PI * 2 + rand() * 0.03;
        const rr = 1.05 + gauss(rand) * 0.035;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dx = U[0] * ca + V[0] * sa, dy = U[1] * ca + V[1] * sa, dz = U[2] * ca + V[2] * sa;
        const speed = v0 * rr;
        putBase(s, ox, oy, oz, dx * speed, dy * speed, dz * speed, colB);
        s.turb = turb * 0.3;
        s.stretch = stretch * 0.85;
        s.size = size0 * 0.9;
      } else {
        const u = rand() * 2 - 1, th = rand() * Math.PI * 2, sq = Math.sqrt(Math.max(0, 1 - u * u));
        const dx = sq * Math.cos(th), dy = u, dz = sq * Math.sin(th);
        const speed = v0 * 0.62 * (0.93 + 0.12 * rand());
        putBase(s, ox, oy, oz, dx * speed, dy * speed, dz * speed, pick(colors, rand));
        s.turb = turb * 0.5;
      }
      s.life *= 0.92 + 0.16 * rand();
    });
  } else if (kind === 'doubleHelix') {
    const count = Math.max(140, Math.floor((def.count ?? 380) * cs));
    env.sparks.spawn(count, (i, s) => {
      const strand = i % 2;
      const t = rand() * 2 - 1;
      const a = t * Math.PI * 2.2 + strand * Math.PI;
      const rad = 0.52;
      const dx = Math.cos(a) * rad, dy = t * 0.88, dz = Math.sin(a) * rad;
      const dl = Math.hypot(dx, dy, dz) || 1;
      const speed = v0 * (0.86 + 0.16 * rand());
      const col = colors[strand % colors.length];
      putBase(s, ox, oy, oz, (dx / dl) * speed, (dy / dl) * speed, (dz / dl) * speed, col);
      s.life = baseLife * (0.92 + 0.22 * rand());
      s.turb = turb * 0.45;
      s.stretch = stretch * 0.95;
    });
  } else if (kind === 'butterfly') {
    const count = Math.max(140, Math.floor((def.count ?? 360) * cs));
    env.sparks.spawn(count, (i, s) => {
      const side = i % 2 === 0 ? 1 : -1;
      const ph = rand() * Math.PI * 2;
      const wing = 0.35 + 0.65 * Math.abs(Math.sin(ph));
      let dx = side * (0.35 + 0.65 * Math.cos(ph) * wing);
      let dy = Math.sin(ph * 2.0) * 0.55 + 0.35 * Math.cos(ph);
      let dz = gauss(rand) * 0.12;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const speed = v0 * (0.72 + 0.3 * rand());
      putBase(s, ox, oy, oz, dx * speed, dy * speed, dz * speed, pick(colors, rand));
      s.life = baseLife * (0.9 + 0.22 * rand());
      s.turb = turb * 0.4;
    });
  }

  // Individual cinders. The wide smoke is lit separately in the harbour pass.
  if (kind === 'peony' || kind === 'chrysanthemum' || kind === 'willow') {
    const sc = Math.min(1.35, def.scale ?? 1);
    const smokeN = Math.max(4, Math.floor(8 * cs * sc));
    env.sparks.spawn(smokeN, (_i, s) => {
      const a = rand() * Math.PI * 2;
      const r = hollow > 0.05 ? hollow + rand() * 0.12 : rand() * 0.32 * R;
      s.x = ox + Math.cos(a) * r; s.y = oy + Math.sin(a) * r * (hollow > 0.05 ? 0.92 : 0.75); s.z = (rand() - 0.5) * 0.3;
      s.vx = Math.cos(a) * 0.05; s.vy = 0.045 + rand() * 0.055; s.vz = 0;
      s.life = 2.6 + rand() * 1.6; s.cool = 1;
      s.size = (0.007 + 0.007 * rand()) * (0.75 + 0.35 * sc);
      s.seed = rand();
      s.r = 0.57; s.g = 0.27; s.b = 0.075;
      s.turb = 0.74; s.drag = 1.72; s.grav = 0.64; s.buoy = 0.035; s.stretch = 0.09;
    });
  }
}
