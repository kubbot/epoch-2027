import {
  Renderer, defaultPost, defaultFrame,
  type FrameState, type FormationParams, type StarState, type PostState, type GlowItem, type BodyState,
} from '../engine/renderer';
import { defaultForces, type SparkForces } from '../engine/sparks';
import type { RibbonHandle, RibbonStyle } from '../engine/ribbons';
import { ACTS, T, actIndexAt, LEGACY_ACT1_START, TOTAL_DURATION, globalToLegacy } from './timeline';
import {
  YEAR_DUR, YEAR_INTRO, WEEK_DUR, YEAR_OUTRO_START, YEAR_WEEKS, YEAR_WEEKS_COUNT, YEAR_WEEK_START, YEAR_CATS,
} from './year2026';
import { fireBurst, type FXEnv, type ShellDef, type SfxName } from './fireworks';
import { SHAPE_INDEX, SHAPE_COUNT, textToWorld, SINGULARITY, VORTEX_CENTER, ECLIPSE, buildShapeLayers } from './shapes';
import type { AudioEngine } from '../audio/engine';
import {
  hexToLinear, mixHex, clamp, lerp, smoothstep, smootherstep, easeOutCubic, easeInOutSine, easeOutQuint, mulberry32, hashString,
} from '../engine/math';

export interface GiftData {
  v?: number;
  name?: string;
  blessing?: string;
  sender?: string;
  photos?: string[];
  room?: string;
}

interface Cam { x: number; y: number; dist: number; fov: number; }
interface Cue { t: number; fn: () => void; }
interface Scheduled { at: number; fn: () => void; }
interface Slowmo { t0: number; t1: number; factor: number; }
interface Rocket {
  t0: number; dur: number; x0: number; y0: number; x1: number; y1: number;
  seed: number; ribbon: RibbonHandle | null; done: boolean; cx: number; cy: number; cu: number;
}
interface LiveGlow { pos: [number, number, number]; color: [number, number, number]; size: number; alpha0: number; rays: number; t0: number; life: number; }
interface LiveFlash { t0: number; amount: number; color: [number, number, number]; }
interface PressState { x0: number; y0: number; t0: number; lx: number; ly: number; moved: number; charging: boolean; charge: number; fluidAcc: number; sparkAcc: number; }

const SERIF_CN = '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif';
const DIAL_CX = 0, DIAL_CY = 3.62, DIAL_RX = 1.42, DIAL_RY = 1.012;

const COL = {
  gold: ['#FFD9A0', '#FFB65C'], goldW: ['#FFDCA8', '#FFEBCB'], white: ['#FFF0DC', '#FFDCAE'],
  pearl: ['#E9F2FF', '#FFFFFF'], ice: ['#BFE4FF', '#EAF7FF', '#8FC8FF'], silver: ['#DCE8F5', '#FFE6C4'],
  champagne: ['#FFE9C6', '#FFF4E2'], emerald: ['#8BE9BE', '#FFD36B'], azure: ['#8AD2FF', '#D8F0FF'],
  coral: ['#FF9A7C', '#FFD36B'], violet: ['#C7AEFF', '#FFD9A0'],
  spectrum: ['#FF8468', '#FFD36B', '#6FF0B4', '#6FC8FF', '#C4A2FF', '#FF9DB0'],
  rose: ['#FF9DB0', '#FFD3C2'], cyan: ['#6FE6FF', '#FFD9A0', '#BFF4FF'], cyber: ['#6FE6FF', '#8E9BFF', '#FFD9A0'],
  fusion: ['#FFE2B8', '#FF9DB0', '#8FE9FF'], iceGold: ['#CFE6FF', '#FFE6C0'],
};

export interface DirectorHooks {
  onLocalFire?: (def: ShellDef, x: number, y: number, delay: number, full?: boolean) => void;
  onCharge?: (charge: number, holding: boolean) => void;
}

export class Director {
  time = 0;
  started = false;
  playing = false;
  /** 'year' = 2026 week-by-week chapter, 'main' = legacy six acts + finale (clock starts at 10). */
  phase: 'year' | 'main' = 'main';
  private yearCues: Cue[] = [];
  private yearCueCursor = 0;
  private dialColors: Float32Array;
  private paused = false;
  private fastForward = false;
  private actIdx = 0;
  private cues: Cue[] = [];
  private cueCursor = 0;
  private scheduled: Scheduled[] = [];
  private slowmos: Slowmo[] = [];
  private rockets: Rocket[] = [];
  private glows: LiveGlow[] = [];
  private flashes: LiveFlash[] = [];
  private countScale = 1;
  private aspect = 0.462;
  private cssW = 390; private cssH = 844;
  private env: FXEnv;
  private gift: GiftData = {};
  private nameLayer = SHAPE_INDEX.name;
  private blessingLayer = SHAPE_INDEX.blessing;
  private hasPhotos = false;
  hooks: DirectorHooks = {};
  private lastDtReal = 0.016;
  private swayX = 0; private swayTarget = 0;
  private fluidAcc = 0; private fluidFreeAcc = 0; private fluidSplatCount = 0;
  private artRibbonA: RibbonHandle | null = null;
  private artRibbonB: RibbonHandle | null = null;
  private heroSparkAcc = 0;
  private press: PressState | null = null;
  private dragFluid = false;
  private freeCounter = 0;
  private lastUserFire = -100;
  private lastAmbient = -100;
  private aiQuietUntil = 0;
  private fusion: { t0: number } | null = null;
  private hapticLast = 0;
  private lastPalette: [number, number, number] = [1, 0.8, 0.5];
  private showStartOffset = 0;
  private layerData: Float32Array[] | null = null;

  constructor(private renderer: Renderer, private audio: AudioEngine, countScale = 1) {
    this.countScale = countScale;
    this.env = {
      sparks: renderer.sparks,
      countScale,
      now: 0,
      schedule: (delay, fn) => this.schedule(delay, fn),
      flash: (pos, color, size, strength) => this.flash(pos, color, size, strength),
      sfx: (name, opts) => this.playSfx(name, opts),
    };
    this.buildCues();
    this.cues.sort((a, b) => a.t - b.t);
    this.buildYearCues();
    this.dialColors = new Float32Array(YEAR_WEEKS_COUNT * 3);
    YEAR_WEEKS.forEach((w, i) => {
      const c = hexToLinear(YEAR_CATS[w.category].colors[0]);
      this.dialColors[i * 3] = c[0] * 0.52 + 0.48; this.dialColors[i * 3 + 1] = c[1] * 0.52 + 0.34; this.dialColors[i * 3 + 2] = c[2] * 0.52 + 0.18;
    });
  }

  // ================= 2026 week-by-week chapter =================
  globalTime(): number { return this.phase === 'year' ? this.time : (this.started ? YEAR_DUR + (this.time - LEGACY_ACT1_START) : 0); }
  get totalDuration(): number { return TOTAL_DURATION; }
  private dialNode(i: number): [number, number] {
    const ang = -Math.PI / 2 + (i / YEAR_WEEKS_COUNT) * Math.PI * 2;
    return [DIAL_CX + Math.cos(ang) * DIAL_RX, DIAL_CY + Math.sin(ang) * DIAL_RY];
  }

  private buildYearCues() {
    const OUT: Cue[] = [];
    const push = (t: number, fn: () => void) => OUT.push({ t, fn });
    for (let i = 0; i < YEAR_WEEKS_COUNT; i++) {
      const w = YEAR_WEEKS[i];
      const tW = YEAR_WEEK_START(i);
      const node = this.dialNode(i);
      const cat = YEAR_CATS[w.category];
      const colors = w.major ? [cat.colors[0], cat.colors[1], '#FFFFFF'] : [cat.colors[0], cat.colors[1]];
      const edgeShrink = i === 13 ? 0.58 : (Math.abs(node[0]) > 0.85 ? 0.72 : 1);
      const def: ShellDef = {
        kind: w.shell, colors, count: Math.round((w.major ? 380 : 260) * (edgeShrink < 1 ? (i === 13 ? 0.62 : 0.78) : 1)), scale: w.scale * edgeShrink,
        life: w.shell === 'willow' ? 3.1 : 2.25, drag: w.shell === 'willow' ? 1.95 : 1.55,
        gravity: w.shell === 'willow' ? 1.1 : 1.0, turbulence: 0.3, stretch: w.shell === 'willow' ? 0.16 : 0.14,
        glitter: w.major ? 0.2 : 0.14, sfx: w.major ? 'bigboom' : 'boom', soundSize: w.major ? 1.15 : 0.62,
        seed: 26000 + i * 97,
      };
      const isRuler = i === 46;
      const tBurst = tW + (isRuler ? 1.0 : 0.14);
      const lead = w.major ? (isRuler ? 1.38 : 0.95) : 0.62;
      const tLaunch = Math.max(0.12, tBurst - lead);
      const dur = tBurst - tLaunch;
      const x0 = Math.abs(node[0]) > 0.55 ? clamp(node[0] * 0.93, -1.45, 1.45) : (i % 2 ? 0.95 : -0.95);
      const tint = hexToLinear(cat.colors[0]);
      push(tLaunch, () => this.launchRocket(tLaunch, dur, x0, 0.06, node[0], node[1], { width: w.major ? 0.023 : 0.017, tint, alpha: 0.95, heat: 1, life: w.major ? 0.62 : 0.46, seed: i * 0.71 + 0.3 }, cat.colors[0]));
      if (isRuler) {
        push(tW + 0.1, () => this.yearLine(84, -1.05, DIAL_CY + 0.42, 1.05, DIAL_CY + 0.42, '#9CCFF5', 0.006, 1.8));
        push(tW + 0.09, () => {
          this.yearLine(10, -1.05, DIAL_CY + 0.3, -1.05, DIAL_CY + 0.55, '#FFFFFF', 0.012, 1.9);
          this.yearLine(10, 1.05, DIAL_CY + 0.3, 1.05, DIAL_CY + 0.55, '#FFFFFF', 0.012, 1.9);
        });
        push(tW + 0.07, () => this.singlePoint(-1.05, DIAL_CY + 0.42, '#FFFFFF', 0.024, 1.8));
        push(tW + 0.09, () => this.singlePoint(1.05, DIAL_CY + 0.42, '#FFFFFF', 0.024, 1.8));
        for (let k = 0; k <= 15; k++) {
          const mx = -1.05 + (2.1 * k) / 15;
          const major = k % 5 === 0;
          push(tW + 0.12 + k * 0.018, () => this.yearLine(major ? 7 : 4, mx, DIAL_CY + (major ? 0.35 : 0.39), mx, DIAL_CY + 0.48, '#E4F4FF', major ? 0.011 : 0.0075, 1.8));
        }
        for (let k = 0; k <= 15; k++) {
          const mT = tW + 0.05 + k * 0.058;
          const mx = -1.05 + (2.1 * k) / 15;
          push(mT, () => this.singlePoint(mx, DIAL_CY + 0.42, '#FFFFFF', 0.02, 0.5));
        }
      }
      push(tBurst, () => this.burst(def, [node[0], node[1], 0]));
      if (w.major && i !== 13) {
        push(tBurst + 0.02, () => this.burst({
          kind: 'ring', colors: [cat.colors[0], '#FFE8C2'], count: 200, scale: w.scale * 0.92, life: 2.2, drag: 1.5,
          ringTilt: 0.16 + ((i * 0.37) % 0.34), turbulence: 0.16, sfx: 'none', flashStrength: 0.25, seed: 36000 + i,
        }, [node[0], node[1], 0]));
      }
      if (w.monthStart && i > 0) {
        push(tW + 0.02, () => this.burst({
          kind: 'ring', colors: ['#FFE2B8', '#FFD08A'], count: 84, scale: 0.32, life: 1.55, drag: 1.6,
          ringTilt: 0.2 + ((i * 0.11) % 0.3), turbulence: 0.14, sfx: 'none', flashStrength: 0.02, seed: 41000 + i,
        }, [1.04, 5.34, 0]));
      }
    }
    // themed accents for milestone weeks (the event drives the picture)
    const sp = (idx: number, fn: () => void) => push(YEAR_WEEK_START(idx) + 0.2, fn);
    push(YEAR_WEEK_START(13) + 0.42, () => {
      this.yearArc(28, -0.18, DIAL_CY + 0.04, 0.86, 1.86, 3.16, '#C6EBFF', 0.016, 1.55);
      this.yearArc(16, -0.1, DIAL_CY + 0.06, 0.79, 2.02, 3.02, '#8AD2FF', 0.011, 1.45);
    });
    sp(16, () => this.burst({ kind: 'crossette', colors: ['#FFD36B', '#FFFFFF'], count: 26, scale: 0.8, life: 2.0, drag: 1.5, sfx: 'none', flashStrength: 0.18, seed: 71017 }, [0, DIAL_CY, 0]));
    sp(23, () => this.burst({ kind: 'doubleHelix', colors: ['#8BE9BE', '#FFD36B'], count: 320, scale: 0.8, life: 2.4, drag: 1.5, sfx: 'none', flashStrength: 0.18, seed: 71024 }, [0, DIAL_CY, 0]));
    sp(28, () => this.burst({ kind: 'spiral', colors: ['#FFD36B', '#FF9A7C'], count: 340, scale: 0.85, life: 2.5, drag: 1.45, ringTilt: 0.4, sfx: 'none', flashStrength: 0.22, seed: 71029 }, [0, DIAL_CY, 0]));
    sp(32, () => this.burst({ kind: 'ring', colors: ['#FFF1D6', '#FFE0A8'], count: 270, scale: 1.0, life: 2.5, drag: 1.35, ringTilt: 0.0, hollow: 0.58, turbulence: 0.12, sfx: 'none', flashStrength: 0.1, seed: 71033 }, [0, DIAL_CY, 0]));
    sp(36, () => this.burst({ kind: 'doubleHelix', colors: ['#6FE6FF', '#B49BFF'], count: 320, scale: 0.82, life: 2.4, drag: 1.45, sfx: 'none', flashStrength: 0.2, seed: 71037 }, [0, DIAL_CY, 0]));
    push(YEAR_WEEK_START(46) + 1.02, () => {
      // one light-day ruler: a thin scale line + tick points blooms once the lone marching light arrives
      this.yearLine(56, -1.12, DIAL_CY + 0.38, 1.12, DIAL_CY + 0.38, '#BFE6FF', 0.0042, 2.0);
      this.yearLine(26, -1.12, DIAL_CY + 0.38, 1.12, DIAL_CY + 0.38, '#EAF7FF', 0.012, 1.9);
      this.yearLine(16, -1.0, DIAL_CY - 0.16, 1.0, DIAL_CY - 0.16, '#8AD2FF', 0.008, 1.55);
      this.burst({ kind: 'star', colors: ['#BFE6FF', '#EAF7FF'], count: 200, scale: 0.62, life: 2.1, drag: 1.58, turbulence: 0.16, sfx: 'none', flashStrength: 0.1, seed: 71047 }, [0, DIAL_CY, 0]);
    });
    sp(48, () => this.burst({ kind: 'ring', colors: ['#8AD2FF', '#FFD9A0'], count: 200, scale: 0.86, life: 2.3, drag: 1.5, ringTilt: 0.34, sfx: 'none', flashStrength: 0.18, seed: 71049 }, [0, DIAL_CY, 0]));
    // outro volley
    const tOut = YEAR_OUTRO_START;
    push(tOut + 0.25, () => this.burst({ kind: 'peony', colors: ['#FFF4E2', '#FFE2B8'], count: 300, scale: 0.62, life: 2.5, drag: 1.5, glitter: 0.18, sfx: 'bigboom', soundSize: 1.1, seed: 88001 }, [-0.72, 5.82, 0]));
    push(tOut + 0.31, () => this.burst({ kind: 'peony', colors: ['#FFE2B8', '#FFD08A'], count: 300, scale: 0.62, life: 2.5, drag: 1.5, glitter: 0.18, sfx: 'none', seed: 88002 }, [0.72, 5.82, 0]));
    push(tOut + 0.27, () => this.burst({ kind: 'ring', colors: ['#FFD9A0', '#FFFFFF'], count: 170, scale: 0.74, life: 2.3, drag: 1.52, ringTilt: 0.22, turbulence: 0.15, sfx: 'none', seed: 88005 }, [-0.72, 5.82, 0]));
    push(tOut + 0.33, () => this.burst({ kind: 'ring', colors: ['#FFD9A0', '#FFFFFF'], count: 170, scale: 0.74, life: 2.3, drag: 1.52, ringTilt: -0.2, turbulence: 0.15, sfx: 'none', seed: 88006 }, [0.72, 5.82, 0]));
    push(tOut + 1.02, () => this.burst({ kind: 'willow', colors: ['#FFD9A0', '#FFC470'], count: 220, scale: 0.64, life: 3.1, drag: 1.95, gravity: 1.1, sfx: 'boom', soundSize: 0.85, seed: 88003 }, [-1.36, 5.34, 0]));
    push(tOut + 1.08, () => this.burst({ kind: 'willow', colors: ['#FFD9A0', '#FFC470'], count: 220, scale: 0.64, life: 3.1, drag: 1.95, gravity: 1.1, sfx: 'none', seed: 88004 }, [1.36, 5.34, 0]));
    // outro: 13 rays collapse from the ring toward the centre — all 53 weeks gathering into one year
    for (let k = 0; k < 13; k++) {
      const idx = k * 4 + 1;
      const ang = -Math.PI / 2 + (idx / YEAR_WEEKS_COUNT) * Math.PI * 2;
      const xa = DIAL_CX + Math.cos(ang) * DIAL_RX * 0.86, ya = DIAL_CY + Math.sin(ang) * DIAL_RY * 0.86;
      const xb = DIAL_CX + Math.cos(ang) * DIAL_RX * 0.14, yb = DIAL_CY + Math.sin(ang) * DIAL_RY * 0.14;
      push(tOut + 0.18 + k * 0.045, () => this.yearLine(38, xa, ya, xb, yb, '#FFE2B8', 0.01, 1.9));
    }
    push(tOut + 0.62, () => this.singlePoint(DIAL_CX, DIAL_CY, '#FFF4E2', 0.045, 2.2));
    // intro: five milestone nodes glimmer before the clock starts — a quiet promise of the year ahead
    const hints: [number, number, string][] = [[0.9, 13, '#BFE6FF'], [1.48, 23, '#FFD36B'], [2.0, 32, '#FFF1D6'], [2.8, 46, '#BFE6FF'], [3.12, 52, '#FF9DB0']];
    for (const [ht, hi, hc] of hints) {
      const n = this.dialNode(hi);
      push(ht, () => this.singlePoint(n[0], n[1], hc, 0.02, 2.3));
    }
    OUT.sort((a, b) => a.t - b.t);
    this.yearCues = OUT;
  }

  private stepYear(dtReal: number) {
    this.time += Math.min(dtReal, 0.05);
    this.env.now = this.time;
    while (this.yearCueCursor < this.yearCues.length && this.yearCues[this.yearCueCursor].t <= this.time + 1e-4) {
      this.yearCues[this.yearCueCursor++].fn();
    }
    this.processScheduled();
    this.stepRockets();
    this.renderer.update(Math.min(dtReal, 0.05), this.time, defaultForces(), dtReal);
    if (this.time >= YEAR_DUR) this.enterMainFromYear();
  }

  private enterMainFromYear() {
    this.phase = 'main';
    this.resetTransient();
    this.time = LEGACY_ACT1_START;
    this.env.now = this.time;
    this.actIdx = 1;
    let lo = 0, hi = this.cues.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.cues[m].t < LEGACY_ACT1_START - 1e-4) lo = m + 1; else hi = m; }
    this.cueCursor = lo;
  }

  private buildYearFrame(): FrameState {
    const t = this.time;
    const f = defaultFrame();
    f.time = t; f.realDtSafe = this.lastDtReal;
    const base = this.baseCam();
    const cam: Cam = { x: this.swayX * 0.06, y: 2.42 + 0.035 * Math.sin(t * 0.22), dist: base.dist * 0.985, fov: 50 };
    f.cam = cam;
    const stars: StarState = { ...f.stars, intensity: 0.82, twinkle: 0.75, tint: [0.86, 0.9, 1.0], tint2: [1, 0.9, 0.76], parallax: [this.swayX * 0.014, 0] };
    const post = defaultPost();
    post.bloomStrength = 0.5; post.reflect = 0.74; post.exposure = 0.92; post.saturation = 1.05;
    const glowsOut: GlowItem[] = [];
    for (const g of this.glows) {
      const age = t - g.t0;
      if (age < 0 || age > g.life) continue;
      glowsOut.push({ pos: g.pos, color: g.color, size: g.size, alpha: g.alpha0 * Math.pow(1 - age / g.life, 2), rays: g.rays });
    }
    this.glows = this.glows.filter((g) => t - g.t0 < g.life + 0.2);
    this.flashes = this.flashes.filter((fl) => t - fl.t0 < 1.3);
    let fa = 0; let fc: [number, number, number] = [1, 0.92, 0.82];
    for (const fl of this.flashes) { const age = t - fl.t0; if (age < 0 || age > 1.2) continue; fa += fl.amount * Math.exp(-age / 0.11); if (fl.amount > 0.2) fc = fl.color; }
    post.flash = Math.min(0.3, fa); post.flashColor = fc;
    for (const r of this.rockets) { if (!r.done && r.cu < 1) glowsOut.push({ pos: [r.cx, r.cy, 0], size: 0.28, color: [1.0, 0.9, 0.72], alpha: 0.28, rays: 0.6 }); }
    const p = t < YEAR_INTRO
      ? clamp((t - 0.15) / (YEAR_INTRO - 0.35), 0, 1) * (YEAR_WEEKS_COUNT - 0.5)
      : clamp((t - YEAR_INTRO) / WEEK_DUR, 0, YEAR_WEEKS_COUNT);
    const introK = Math.max(smoothstep(0.12, 0.9, t), smoothstep(YEAR_INTRO - 1.25, YEAR_INTRO + 0.35, t));
    const endFade = 1 - smoothstep(YEAR_DUR - 1.2, YEAR_DUR - 0.05, t);
    let dialPulse = 1.0;
    const wIdx = Math.floor((t - YEAR_INTRO) / WEEK_DUR);
    if (wIdx === 46) {
      const tW = YEAR_WEEK_START(46);
      dialPulse -= 0.5 * smoothstep(tW - 0.06, tW + 0.2, t) * (1 - smoothstep(tW + 0.98, tW + 1.3, t));
    }
    f.dial = {
      progress: p, alpha: introK * endFade, center: [DIAL_CX, DIAL_CY], rxWorld: DIAL_RX, ryWorld: DIAL_RY,
      colors: this.dialColors, pulse: dialPulse,
    };
    f.stars = stars; f.post = post; f.bodies = {}; f.formations = []; f.fluidGain = 0;
    f.trail = { tau: 0.62, soft: 0.3, drift: [0, 0] };
    f.glows = glowsOut; f.photo = null;
    return f;
  }

  /** Upload prebuilt shape layers (call once after creation; built with font data ready). */
  initShapes(layers: Float32Array[]) {
    this.layerData = layers;
    for (let i = 0; i < layers.length; i++) this.renderer.formation.updateLayer(i, layers[i]);
  }

  setViewport(cssW: number, cssH: number) {
    this.cssW = cssW; this.cssH = cssH; this.aspect = cssW / cssH;
  }

  async setGift(gift: GiftData) {
    this.gift = gift || {};
    const name = (this.gift.name ?? '').trim().slice(0, 12);
    if (name && this.layerData) {
      const arr = textToWorld(name, { family: SERIF_CN, weight: 600, cx: 0, cy: 3.2, maxW: 3.25, maxH: 0.6, depth: 0.04 }, SHAPE_COUNT, hashString(name));
      this.renderer.formation.updateLayer(this.nameLayer, arr);
    }
    const bl = (this.gift.blessing ?? '').trim().slice(0, 40);
    if (this.gift.name && this.layerData) {
      if (bl) {
        const arr = textToWorld(bl, { family: SERIF_CN, weight: 500, cx: 0, cy: 2.64, maxW: 3.3, maxH: 0.3, depth: 0.03 }, SHAPE_COUNT, hashString(bl) + 1);
        this.renderer.formation.updateLayer(this.blessingLayer, arr);
      } else {
        this.renderer.formation.updateLayer(this.blessingLayer, new Float32Array(0));
      }
    } else if (this.gift.blessing) {
      // no name but blessing given: keep default name layer? show only blessing
      const arr = textToWorld(bl, { family: SERIF_CN, weight: 500, cx: 0, cy: 2.64, maxW: 3.3, maxH: 0.3, depth: 0.03 }, SHAPE_COUNT, hashString(bl) + 1);
      this.renderer.formation.updateLayer(this.blessingLayer, arr);
    }
    const photos = this.gift.photos ?? [];
    await this.renderer.photoRing.setPhotos(photos);
    this.hasPhotos = this.renderer.photoRing.count > 0;
  }

  setHooks(h: DirectorHooks) { this.hooks = h; }

  // ================= camera helpers =================
  private tanHalfFov(fov = 50) { return Math.tan((fov * Math.PI) / 360); }
  baseCam(): Cam {
    const halfH = Math.max(3.7, 2.05 / this.aspect);
    return { x: 0, y: 2.35, dist: halfH / this.tanHalfFov(), fov: 50 };
  }
  endCam(): Cam {
    const halfH = Math.max(2.5, 2.42 / this.aspect);
    return { x: 0, y: 3.55, dist: halfH / this.tanHalfFov(), fov: 50 };
  }
  private projectUv(cam: Cam, wx: number, wy: number): [number, number] {
    const L = Math.hypot(cam.x, cam.dist);
    const fx = -cam.x / L, fz = -cam.dist / L;
    const rx = cam.dist / L, rz = -cam.x / L;
    const relx = wx - cam.x, rely = wy - cam.y, relz = -cam.dist;
    const zc = relx * fx + relz * fz;
    const xc = relx * rx + relz * rz;
    const tan = this.tanHalfFov(cam.fov);
    return [0.5 + (xc / Math.max(0.1, zc)) * 0.5 / (tan * this.aspect), 0.5 + (rely / Math.max(0.1, zc)) * 0.5 / tan];
  }
  private screenToWorld(px: number, py: number, cam: Cam): [number, number] {
    const ux = px / this.cssW, uy = 1 - py / this.cssH;
    const tan = this.tanHalfFov(cam.fov);
    const halfH = tan * cam.dist;
    return [(ux - 0.5) * 2 * halfH * this.aspect, cam.y + (uy - 0.5) * 2 * halfH];
  }
  private currentCam(): Cam {
    const t = this.time;
    if (t < T.finale) {
      if (t < 11) return this.baseCam();
      if (t < 35) {
        const u = t - 10; const c = this.baseCam();
        c.y += 0.12 * smoothstep(0, 6, u) - 0.05 * smoothstep(23, 25, u);
        c.dist *= 1 - 0.03 * smoothstep(0, 5, u) + 0.02 * smoothstep(23, 25, u);
        return c;
      }
      if (t < 58) {
        const c = this.baseCam();
        c.dist *= 0.985;
        c.x += 0.03 * Math.sin((t - 35) * 0.8);
        return c;
      }
      if (t < 82) {
        const u = t - 58; const c = this.baseCam();
        c.y -= 0.05 * smoothstep(0, 5, u);
        c.dist *= 0.99 - 0.035 * smoothstep(0, 9, u) * (1 - smoothstep(70, 81, u));
        return c;
      }
      if (t < 104) {
        const u = t - 82; const c = this.baseCam();
        c.y += 0.10 * smoothstep(0, 8, u);
        c.dist *= 1 + 0.045 * smoothstep(0, 7, u);
        c.x += 0.03 * Math.sin(u * 0.22);
        return c;
      }
      // act 5
      const u = t - 104; const c = this.baseCam();
      c.y += 0.05 * smoothstep(0, 5, u);
      c.dist *= 1 - 0.10 * smoothstep(126.2, 129.5, t);
      return c;
    }
    // finale
    const a = this.baseCam(), b = this.endCam();
    const m = smootherstep(130.25, 132.7, t);
    const c: Cam = { x: 0, y: lerp(a.y, b.y, m), dist: lerp(a.dist, b.dist, m), fov: 50 };
    if (t >= T.free) {
      const u = t - T.free;
      const m2 = smoothstep(T.free, T.free + 2.4, t);
      c.dist = b.dist * (1 + 0.065 * m2) * (1 - 0.015 * Math.sin(u * 0.19));
      c.y = b.y - 0.2 * m2 + 0.05 * Math.sin(u * 0.26);
    }
    if (t > 152.25 && t < 153.2) {
      const k2 = Math.exp(-(t - 152.25) * 3.6) * (t > 152.3 ? 1 : 0.5);
      c.x += Math.sin(t * 88) * 0.014 * k2;
      c.y += Math.cos(t * 73) * 0.01 * k2;
    }
    const widen = smoothstep(145.8, 147.4, t) * (1 - smoothstep(153.05, 153.98, t));
    c.dist *= 1 + 0.038 * widen;
    if (t > T.detonate && t < T.detonate + 0.7) {
      const k = Math.exp(-(t - T.detonate) * 7.0);
      c.x += Math.sin(t * 92) * 0.018 * k;
      c.y += Math.cos(t * 77) * 0.014 * k;
    }
    return c;
  }

  // ================= cue construction =================
  private addCue(t: number, fn: () => void) { this.cues.push({ t, fn }); }
  private schedule(delay: number, fn: () => void) { this.scheduled.push({ at: this.time + delay, fn }); }
  private sm(t0: number, t1: number, factor: number) { this.slowmos.push({ t0: t0 + 0.03, t1: Math.max(t1, t0 + 0.2), factor: Math.min(0.48, factor + 0.1) }); }

  private playSfx(name: string, opts: { size?: number; pan?: number; pitch?: number } = {}) {
    if (this.fastForward) return;
    this.audio.sfx(name, opts);
  }
  private haptic(pattern: number | number[]) {
    if (this.fastForward) return;
    const now = performance.now();
    if (now - this.hapticLast < 45) return;
    this.hapticLast = now;
    try { navigator.vibrate?.(pattern); } catch { /* ignore */ }
  }
  private flash(pos: [number, number, number], color: [number, number, number], size: number, strength: number) {
    this.glows.push({ pos, color, size: size * 0.3, alpha0: strength * 0.1, rays: 1, t0: this.time, life: 0.4 });
    this.flashes.push({ t0: this.time, amount: 0.03 * Math.max(0, strength - 0.6), color });
  }
  burst(def: ShellDef, origin: [number, number, number]) {
    fireBurst(this.env, def, origin);
    const sz = def.soundSize ?? (0.5 + 0.5 * (def.scale ?? 1));
    if (sz > 0.85 && def.kind !== 'crossette') this.haptic(sz > 1.4 ? [16, 26, 30] : 12);
  }

  private launchRocket(tLaunch: number, dur: number, x0: number, y0: number, x1: number, y1: number, style?: Partial<RibbonStyle>, colorHex?: string) {
    if (this.rockets.length > 60) return;
    const tint: [number, number, number] = colorHex ? hexToLinear(colorHex) : [1, 0.86, 0.62];
    const st: RibbonStyle = {
      tint, width: 0.019, alpha: 0.92, heat: 1, life: 0.5, seed: Math.random() * 10,
      ...style,
    };
    const ribbon = this.renderer.ribbons.spawn(st, x0, y0, 0);
    this.rockets.push({ t0: tLaunch, dur, x0, y0, x1, y1, seed: Math.random() * 6.28, ribbon, done: false, cx: x0, cy: y0, cu: 0 });
    if (!this.fastForward) this.playSfx('whoosh', { size: 0.35 + 0.12 * y1, pan: clamp(x1 / 2.4, -0.8, 0.8) });
  }

  /** Rocket + apex burst helper. Returns absolute launch info for duo sync. */
  private rocketBurst(tApex: number, x: number, y: number, def: ShellDef, o: { dur?: number; x0?: number; style?: Partial<RibbonStyle>; actStart?: number; rocketX?: number; rocketY?: number } = {}) {
    const actStart = o.actStart ?? ACTS[actIndexAt(Math.max(0, tApex - 0.01))].start;
    let dur = o.dur ?? clamp(0.5 + 0.14 * Math.sqrt(Math.max(0.5, y)), 0.62, 1.2);
    let tLaunch = tApex - dur;
    if (tLaunch < actStart + 0.04) { tLaunch = actStart + 0.04; dur = Math.max(0.3, tApex - tLaunch); }
    const x0 = o.x0 ?? clamp(x * 0.72 + (Math.random() - 0.5) * 0.25, -1.6, 1.6);
    const launchAt = tLaunch;
    this.addCue(launchAt, () => this.launchRocket(launchAt, dur, x0, 0.05, o.rocketX ?? x, o.rocketY ?? y, o.style, def.colors[0]));
    this.addCue(tApex, () => this.burst(def, [x, y, 0]));
  }
  private B(t: number, def: ShellDef, x: number, y: number) { this.addCue(t, () => this.burst(def, [x, y, 0])); }
  private RB(tApex: number, x: number, y: number, def: ShellDef, o: { dur?: number; x0?: number; style?: Partial<RibbonStyle>; actStart?: number; rocketX?: number; rocketY?: number } = {}) {
    this.rocketBurst(tApex, x, y, def, o);
  }
  private pistil(tApex: number, x: number, y: number, colors: string[], scale = 0.42) {
    this.addCue(tApex, () => {
      this.schedule(0.2, () => this.burst({ kind: 'peony', colors, count: 180, scale, life: 1.7, drag: 1.85, turbulence: 0.3, sfx: 'none', soundSize: 0.4 }, [x, y, 0]));
    });
  }
  private crackleAt(t: number, x: number, y: number, size = 1.0) {
    this.addCue(t, () => this.playSfx('crackle', { size, pan: clamp(x / 2.4, -0.8, 0.8) }));
  }

  private buildCues() {
    // ================= PROLOGUE 0–10 =================
    this.addCue(0.5, () => this.launchRocket(0.5, 1.55, -0.35, 0.05, 0.05, 3.55, { tint: [1, 0.86, 0.62], width: 0.022 }, '#FFD9A0'));
    this.addCue(2.05, () => {
      this.burst({ kind: 'peony', colors: [...COL.goldW], count: 400, scale: 1.38, life: 3.0, drag: 1.45, stretch: 0.17, glitter: 0.16, sfx: 'bigboom', soundSize: 1.55 }, [0.05, 3.55, 0]);
      this.burst({ kind: 'willow', colors: ['#FFC97A', '#FFB457'], count: 340, scale: 1.15, life: 4.3, gravity: 1.12, drag: 1.95, stretch: 0.17, sfx: 'none' }, [0.05, 3.55, 0]);
    });
    this.sm(2.05, 2.58, 0.27);
    this.crackleAt(2.35, 0.05, 3.55, 1.1);
    this.RB(4.15, 1.22, 2.95, { kind: 'peony', colors: [...COL.gold], count: 300, scale: 0.6, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 }, { dur: 0.85 });
    this.RB(4.72, -1.22, 3.05, { kind: 'peony', colors: [...COL.champagne], count: 300, scale: 0.62, life: 2.2, drag: 1.65, sfx: 'boom', soundSize: 0.8 }, { dur: 0.9 });
    this.RB(6.6, 0.5, 3.95, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 520, scale: 1.0, life: 2.8, drag: 1.62, sfx: 'boom', soundSize: 1.1 }, { dur: 1.15 });
    this.pistil(6.6, 0.5, 3.95, [...COL.rose], 0.42);
    this.RB(8.15, -0.75, 3.45, { kind: 'willow', colors: [...COL.gold], count: 340, scale: 0.88, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 }, { dur: 0.95 });
    this.RB(9.5, 0.0, 4.05, { kind: 'peony', colors: [...COL.goldW], count: 520, scale: 1.12, life: 2.6, drag: 1.48, glitter: 0.15, sfx: 'bigboom', soundSize: 1.35 }, { dur: 1.15 });
    this.RB(9.62, 0.0, 4.05, { kind: 'ring', colors: [...COL.champagne], count: 270, scale: 1.18, life: 2.4, drag: 1.55, ringTilt: 0.24, sfx: 'none' }, { dur: 0.7, x0: 0.2 });

    // ================= ACT 1 ARTEMIS 10–35 =================
    this.addCue(15.28, () => { if (!this.fastForward) this.audio.duck(0.22, 0.5); });
    this.addCue(18.72, () => { if (!this.fastForward) this.audio.duck(1.0, 0.5); });
    // Artemis free-return ribbon
    this.addCue(11.0, () => {
      this.artRibbonA = this.renderer.ribbons.spawn({ tint: [0.55, 0.8, 1.0], width: 0.026, alpha: 1, heat: 1, life: 1.1, seed: 3.3 }, 0.55 + 1.32 * Math.cos(2.95), 3.28 + 1.32 * Math.sin(2.95) * 0.5 + 0.4, 0);
    });
    this.addCue(15.1, () => { this.artRibbonA?.stop(); });
    this.addCue(18.9, () => {
      this.artRibbonB = this.renderer.ribbons.spawn({ tint: [0.6, 0.84, 1.0], width: 0.028, alpha: 1, heat: 1, life: 1.15, seed: 4.1 }, 0.55 + 1.32 * Math.cos(-0.75), 3.28 + 1.32 * Math.sin(-0.75) * 0.5, 0);
    });
    this.addCue(21.6, () => { this.artRibbonB?.stop(); });
    this.RB(18.95, -0.1, 4.05, { kind: 'peony', colors: [...COL.ice], count: 500, scale: 1.25, life: 2.85, drag: 1.45, glitter: 0.18, sfx: 'bigboom', soundSize: 1.55 }, { style: { tint: [0.7, 0.86, 1] } });
    this.addCue(18.95, () => this.burst({ kind: 'ring', colors: [...COL.pearl], count: 300, scale: 1.3, life: 2.6, drag: 1.5, ringTilt: 0.22, sfx: 'none' }, [-0.1, 4.05, 0]));
    this.sm(18.95, 19.48, 0.3);
    this.crackleAt(19.25, -0.1, 4.05, 1.0);
    this.RB(20.4, -0.95, 3.2, { kind: 'peony', colors: [...COL.pearl], count: 300, scale: 0.66, life: 2.1, drag: 1.6, sfx: 'boom', soundSize: 0.8 });
    this.RB(21.0, 0.95, 3.4, { kind: 'peony', colors: [...COL.ice], count: 300, scale: 0.7, life: 2.1, drag: 1.6, sfx: 'boom', soundSize: 0.8 });
    this.RB(22.2, 0.45, 3.55, { kind: 'willow', colors: [...COL.silver], count: 320, scale: 0.9, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 1.0 });
    this.RB(23.8, -0.65, 3.85, { kind: 'chrysanthemum', colors: [...COL.pearl], count: 520, scale: 0.95, life: 2.9, drag: 1.62, sfx: 'boom', soundSize: 1.05 });
    this.pistil(23.8, -0.65, 3.85, [...COL.ice], 0.42);
    this.RB(25.4, 0.7, 3.45, { kind: 'ring', colors: [...COL.ice], count: 290, scale: 0.95, life: 2.4, drag: 1.55, ringTilt: 0.3, sfx: 'boom', soundSize: 0.95 });
    this.addCue(25.4, () => this.burst({ kind: 'peony', colors: [...COL.pearl], count: 140, scale: 0.42, life: 1.8, drag: 1.9, sfx: 'none' }, [0.7, 3.45, 0]));
    this.RB(26.9, -0.5, 4.0, { kind: 'crossette', colors: ['#BFE4FF', '#FFF4E2'], count: 26, scale: 0.9, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(28.5, 0.0, 3.88, { kind: 'peony', colors: [...COL.silver], count: 560, scale: 1.22, life: 2.8, drag: 1.45, glitter: 0.16, sfx: 'bigboom', soundSize: 1.5 });
    this.addCue(28.5, () => this.burst({ kind: 'willow', colors: [...COL.gold], count: 300, scale: 0.85, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'none' }, [0.0, 3.88, 0]));
    this.pistil(28.5, 0.0, 3.88, [...COL.rose], 0.4);
    this.sm(28.5, 28.98, 0.3);
    this.crackleAt(28.8, 0, 3.88, 1.1);
    this.RB(30.3, -1.0, 3.25, { kind: 'peony', colors: [...COL.pearl], count: 280, scale: 0.66, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(31.1, 1.0, 3.6, { kind: 'peony', colors: [...COL.gold], count: 280, scale: 0.7, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(31.9, 0.0, 4.0, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 520, scale: 0.96, life: 2.8, drag: 1.6, sfx: 'boom', soundSize: 1.05 });
    this.pistil(31.9, 0.0, 4.0, [...COL.ice], 0.42);
    this.RB(33.2, -0.5, 3.4, { kind: 'willow', colors: [...COL.gold], count: 320, scale: 0.82, life: 3.5, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.9 });
    this.RB(33.9, 0.55, 3.5, { kind: 'peony', colors: [...COL.champagne], count: 300, scale: 0.68, life: 2.2, drag: 1.65, sfx: 'boom', soundSize: 0.8 });

    // ================= ACT 2 WORLD CUP 35–58 =================
    this.RB(36.3, -1.2, 3.05, { kind: 'peony', colors: [...COL.emerald], count: 400, scale: 0.8, life: 2.3, drag: 1.6, glitter: 0.15, sfx: 'boom', soundSize: 0.95 });
    this.RB(36.9, 1.2, 3.15, { kind: 'peony', colors: [...COL.coral], count: 400, scale: 0.8, life: 2.3, drag: 1.6, glitter: 0.15, sfx: 'boom', soundSize: 0.95 });
    this.RB(37.5, 0, 3.85, { kind: 'ring', colors: [...COL.gold], count: 290, scale: 0.98, life: 2.35, drag: 1.55, ringTilt: 0.28, sfx: 'boom', soundSize: 1.0 });
    this.RB(38.1, 0, 3.95, { kind: 'peony', colors: [...COL.azure], count: 460, scale: 1.05, life: 2.5, drag: 1.52, glitter: 0.15, sfx: 'boom', soundSize: 1.05 });
    this.pistil(38.1, 0, 3.95, [...COL.gold], 0.42);
    this.RB(38.8, -1.3, 3.7, { kind: 'peony', colors: [...COL.violet], count: 240, scale: 0.56, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(39.1, 1.3, 3.78, { kind: 'peony', colors: [...COL.coral], count: 240, scale: 0.56, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(39.75, 0, 4.1, { kind: 'willow', colors: [...COL.gold], count: 340, scale: 1.12, life: 3.7, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 1.1 });
    this.RB(40.5, -0.85, 3.5, { kind: 'ring', colors: ['#FFD36B', '#FFF1D6'], count: 230, scale: 0.72, life: 2.2, drag: 1.6, ringTilt: 0.35, sfx: 'boom', soundSize: 0.85 });
    this.RB(40.85, 0.85, 3.6, { kind: 'ring', colors: ['#FF9DB0', '#FFD9C0'], count: 230, scale: 0.72, life: 2.2, drag: 1.6, ringTilt: 0.35, sfx: 'boom', soundSize: 0.85 });
    this.RB(41.4, 0, 3.85, { kind: 'crossette', colors: ['#FFD36B', '#FF8468'], count: 28, scale: 0.95, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 1.0 });
    this.RB(42.2, -1.2, 3.4, { kind: 'peony', colors: [...COL.azure], count: 250, scale: 0.62, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(42.5, 1.2, 3.5, { kind: 'peony', colors: [...COL.coral], count: 250, scale: 0.62, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(43.2, 0, 3.85, { kind: 'spiral', colors: ['#8BE9BE', '#8AD2FF'], count: 430, scale: 1.0, life: 2.6, drag: 1.55, ringTilt: 0.5, sfx: 'boom', soundSize: 1.05 });
    this.RB(44.0, -0.7, 3.5, { kind: 'saturn', colors: ['#FFD36B', '#6CF0B0'], count: 420, scale: 0.82, life: 2.4, drag: 1.55, sfx: 'boom', soundSize: 0.95 });
    this.RB(44.35, 0.75, 3.65, { kind: 'saturn', colors: ['#FF9DB0', '#6FC8FF'], count: 420, scale: 0.82, life: 2.4, drag: 1.55, sfx: 'boom', soundSize: 0.95 });
    this.RB(45.0, 0, 4.0, { kind: 'peony', colors: [...COL.goldW], count: 580, scale: 1.25, life: 2.7, drag: 1.42, glitter: 0.18, sfx: 'bigboom', soundSize: 1.55 });
    this.addCue(45.0, () => this.burst({ kind: 'ring', colors: [...COL.gold], count: 300, scale: 1.2, life: 2.5, drag: 1.5, ringTilt: 0.26, sfx: 'none' }, [0, 4.0, 0]));
    this.sm(45.0, 45.46, 0.3);
    this.crackleAt(45.3, 0, 4.0, 1.15);
    // quick volley
    this.RB(45.9, -1.2, 3.2, { kind: 'peony', colors: [...COL.emerald], count: 220, scale: 0.52, life: 1.9, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(46.12, 1.25, 3.45, { kind: 'peony', colors: [...COL.azure], count: 220, scale: 0.52, life: 1.9, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(46.34, 0, 3.25, { kind: 'peony', colors: [...COL.coral], count: 240, scale: 0.55, life: 1.9, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(46.56, 0.6, 4.15, { kind: 'peony', colors: [...COL.violet], count: 220, scale: 0.48, life: 1.9, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(46.78, -0.6, 4.1, { kind: 'peony', colors: [...COL.gold], count: 220, scale: 0.48, life: 1.9, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(47.6, 0, 3.45, { kind: 'palm', colors: ['#FFD36B', '#6CF0B0'], count: 84, scale: 1.0, life: 2.9, drag: 1.6, sfx: 'boom', soundSize: 1.1 });
    this.RB(48.4, -0.9, 3.7, { kind: 'butterfly', colors: ['#6FC8FF', '#FF9DB0'], count: 360, scale: 0.78, life: 2.4, drag: 1.6, sfx: 'boom', soundSize: 0.95 });
    this.RB(48.7, 0.9, 3.7, { kind: 'butterfly', colors: ['#FFD36B', '#C4A2FF'], count: 360, scale: 0.78, life: 2.4, drag: 1.6, sfx: 'boom', soundSize: 0.95 });
    this.RB(49.4, 0, 3.75, { kind: 'doubleHelix', colors: ['#6CF0B0', '#FFD36B'], count: 390, scale: 0.92, life: 2.5, drag: 1.55, sfx: 'boom', soundSize: 1.05 });
    // confetti motes (slow fall)
    const confetti = (): ShellDef => ({ kind: 'peony', colors: [...COL.spectrum], count: 280, scale: 1.0, life: 4.3, gravity: 0.22, drag: 2.6, turbulence: 1.5, stretch: 0.012, size: 0.013, glitter: 0.04, sfx: 'fizz', soundSize: 0.6 });
    this.B(50.3, confetti(), 0, 4.45);
    this.B(51.0, confetti(), -0.72, 4.3);
    this.B(51.6, confetti(), 0.72, 4.36);
    this.RB(51.2, -1.1, 3.3, { kind: 'peony', colors: [...COL.gold], count: 250, scale: 0.58, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(51.7, 1.1, 3.5, { kind: 'peony', colors: [...COL.emerald], count: 250, scale: 0.58, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(52.2, 0, 3.95, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 500, scale: 0.92, life: 2.8, drag: 1.62, sfx: 'boom', soundSize: 1.05 });
    this.RB(53.3, 0, 3.8, { kind: 'ring', colors: [...COL.gold], count: 280, scale: 1.05, life: 2.4, drag: 1.5, ringTilt: 0.26, sfx: 'boom', soundSize: 1.0 });
    this.RB(53.9, -1.1, 3.25, { kind: 'peony', colors: [...COL.coral], count: 250, scale: 0.58, life: 2.0, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(54.2, 1.1, 3.45, { kind: 'peony', colors: [...COL.azure], count: 250, scale: 0.58, life: 2.0, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(54.5, -0.1, 4.25, { kind: 'peony', colors: [...COL.emerald], count: 280, scale: 0.62, life: 2.1, drag: 1.62, sfx: 'boom', soundSize: 0.85 });
    this.RB(55.6, 0, 3.9, { kind: 'willow', colors: [...COL.gold], count: 360, scale: 1.12, life: 3.7, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 1.15 });
    this.addCue(55.6, () => this.burst({ kind: 'peony', colors: [...COL.rose], count: 300, scale: 0.62, life: 2.2, drag: 1.65, sfx: 'none' }, [0, 3.9, 0]));
    this.RB(56.9, 0.6, 3.5, { kind: 'peony', colors: [...COL.gold], count: 280, scale: 0.56, life: 2.2, drag: 1.65, sfx: 'boom', soundSize: 0.8 });

    // ================= ACT 3 ECLIPSE 58–82 =================
    this.RB(66.0, 0.0, 3.72, { kind: 'ring', colors: ['#FFF1D6', '#FFE0A8'], count: 220, scale: 1.5, life: 2.7, drag: 1.32, turbulence: 0.2, stretch: 0.11, ringTilt: 0.0, sfx: 'bigboom', soundSize: 1.5, hollow: 1.1, flashStrength: 0.12 }, { style: { tint: [1, 0.9, 0.72], width: 0.026 }, rocketX: -1.28, rocketY: 2.62 });
    this.addCue(66.0, () => this.burst({ kind: 'peony', colors: ['#FFF1D6', '#FFDFA8'], count: 320, scale: 1.2, life: 2.9, drag: 1.32, turbulence: 0.26, stretch: 0.12, sfx: 'none', hollow: 1.1, flashStrength: 0.08, flat: 0.08 }, [0, 3.72, 0]));
    this.sm(66.0, 66.95, 0.22);
    this.addCue(66.05, () => this.playSfx('shimmer', { size: 1.2 }));
    this.crackleAt(66.4, 0, 3.72, 1.0);
    this.RB(67.7, 0.0, 3.72, { kind: 'ring', colors: ['#FFFFFF', '#FFE6C0'], count: 280, scale: 1.12, life: 2.7, drag: 1.5, ringTilt: 0.16, sfx: 'boom', soundSize: 1.0, hollow: 0.98, flashStrength: 0.3 }, { rocketX: 1.26, rocketY: 2.58 });
    this.RB(68.8, -0.25, 3.6, { kind: 'willow', colors: ['#FFE9C6', '#FFD9A0'], count: 300, scale: 0.82, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 });
    this.RB(69.5, 0.3, 3.45, { kind: 'willow', colors: ['#FFE9C6', '#FFD9A0'], count: 300, scale: 0.82, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 });
    this.RB(71.55, 0.0, 3.72, { kind: 'chrysanthemum', colors: ['#FFF1D8', '#FFDFA8'], count: 460, scale: 1.36, life: 3.0, drag: 1.45, turbulence: 0.28, stretch: 0.135, sfx: 'bigboom', soundSize: 1.55, hollow: 1.1, flashStrength: 0.16, flat: 0.08 }, { dur: 1.1, rocketX: -1.28, rocketY: 2.62 });
    this.addCue(71.55, () => this.burst({ kind: 'ring', colors: ['#FFE9C6', '#FFFFFF'], count: 190, scale: 1.5, life: 2.6, drag: 1.4, ringTilt: 0.1, sfx: 'none', hollow: 1.12, flashStrength: 0.08 }, [0, 3.72, 0]));
    this.sm(71.55, 72.0, 0.26);
    this.addCue(71.6, () => this.playSfx('shimmer', { size: 1.1 }));
    this.RB(73.0, -1.15, 3.1, { kind: 'peony', colors: ['#FFF1D6', '#FFFFFF'], count: 280, scale: 0.62, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(73.5, 1.15, 3.2, { kind: 'peony', colors: ['#FFF1D6', '#FFE2B0'], count: 280, scale: 0.62, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(74.6, 0.0, 3.72, { kind: 'spiral', colors: ['#FFFFFF', '#FFE0A8'], count: 430, scale: 1.15, life: 2.8, drag: 1.5, ringTilt: 0.42, sfx: 'boom', soundSize: 1.1, hollow: 0.72, flashStrength: 0.35 }, { dur: 1.0, rocketX: 1.28, rocketY: 2.6 });
    this.RB(76.4, -0.6, 3.9, { kind: 'crossette', colors: ['#FFF1D6', '#FFFFFF'], count: 26, scale: 0.85, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(77.3, 0.65, 3.85, { kind: 'crossette', colors: ['#FFF1D6', '#FFE2B0'], count: 26, scale: 0.85, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(78.6, 0.0, 3.7, { kind: 'peony', colors: ['#FFF4E2', '#FFE9C6'], count: 380, scale: 0.9, life: 2.4, drag: 1.58, glitter: 0.12, sfx: 'boom', soundSize: 1.0 });
    this.RB(79.9, 0.0, 3.55, { kind: 'willow', colors: ['#FFD9A0', '#FFC98A'], count: 320, scale: 0.85, life: 3.5, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 });
    this.RB(81.0, -0.85, 3.3, { kind: 'peony', colors: ['#FFE9C6', '#FFFFFF'], count: 250, scale: 0.55, life: 2.1, drag: 1.7, sfx: 'boom', soundSize: 0.8 });
    this.RB(81.35, 0.85, 3.45, { kind: 'peony', colors: ['#FFE9C6', '#FFFFFF'], count: 250, scale: 0.55, life: 2.1, drag: 1.7, sfx: 'boom', soundSize: 0.8 });

    // ================= ACT 4 VOYAGER 82–104 =================
    this.RB(88.5, 0.95, 3.55, { kind: 'peony', colors: ['#BFE9FF', '#E8F7FF'], count: 190, scale: 0.44, life: 2.8, drag: 1.45, turbulence: 0.3, sfx: 'distant', soundSize: 0.85 }, { dur: 0.8, style: { width: 0.013, alpha: 0.75 } });
    this.RB(88.62, 0.95, 3.55, { kind: 'willow', colors: ['#9FDFFF', '#D8F4FF'], count: 120, scale: 0.34, life: 3.4, gravity: 0.9, drag: 1.85, sfx: 'none' }, { dur: 0.6, x0: 0.9 });
    this.RB(92.7, 0.62, 3.75, { kind: 'peony', colors: ['#BFE9FF', '#E4F5FF'], count: 420, scale: 0.86, life: 2.9, drag: 1.45, glitter: 0.15, sfx: 'distant', soundSize: 1.1 }, { style: { tint: [0.65, 0.86, 1] } });
    this.addCue(92.7, () => this.burst({ kind: 'ring', colors: ['#9FDFFF', '#E8F7FF'], count: 260, scale: 0.85, life: 2.6, drag: 1.55, ringTilt: 0.26, sfx: 'none', flashStrength: 0.2 }, [0.62, 3.75, 0]));
    this.pistil(92.7, 0.62, 3.75, ['#FFE9C6'], 0.3);
    // one light-day ticks
    [96.0, 96.35, 96.7, 97.05, 97.4, 97.75].forEach((t, i) => {
      this.B(t, { kind: 'peony', colors: ['#FFE6C2', '#BFE9FF'], count: 90, scale: 0.24, life: 3.2, gravity: 0.3, drag: 3.0, turbulence: 0.6, stretch: 0.02, size: 0.014, sfx: 'pop', soundSize: 0.3, flashStrength: 0.2 }, 1.3, 1.85 + i * 0.52);
      this.addCue(t, () => this.playSfx('pop', { size: 0.3, pitch: 0.8 + i * 0.07, pan: 0.55 }));
    });
    this.RB(98.8, 0.68, 3.95, { kind: 'willow', colors: ['#A8E4FF', '#FFE9C6'], count: 380, scale: 1.1, life: 3.9, gravity: 1.05, drag: 1.9, sfx: 'distant', soundSize: 1.15 }, { dur: 1.05, style: { tint: [0.62, 0.86, 1], width: 0.024 } });
    this.addCue(98.8, () => this.burst({ kind: 'peony', colors: ['#D8F4FF', '#FFFFFF'], count: 280, scale: 0.72, life: 2.4, drag: 1.55, turbulence: 0.3, sfx: 'none', flashStrength: 0.4 }, [0.68, 3.95, 0]));
    this.RB(100.7, 0.35, 3.4, { kind: 'peony', colors: ['#FFE9C6', '#FFF4E2'], count: 250, scale: 0.56, life: 2.1, drag: 1.65, sfx: 'distant', soundSize: 0.8 }, { style: { width: 0.014, alpha: 0.8 } });
    this.RB(101.5, 1.2, 3.6, { kind: 'peony', colors: ['#BFE9FF', '#E8F7FF'], count: 250, scale: 0.56, life: 2.1, drag: 1.65, sfx: 'distant', soundSize: 0.8 }, { style: { width: 0.014, alpha: 0.8 } });
    this.RB(102.7, 1.05, 4.3, { kind: 'peony', colors: ['#BFE9FF', '#E8F7FF'], count: 140, scale: 0.32, life: 2.6, drag: 1.6, sfx: 'distant', soundSize: 0.5 }, { dur: 0.8, style: { width: 0.012, alpha: 0.6 } });

    // ================= ACT 5 AI × MATH 104–130 =================
    this.addCue(129.15, () => { if (!this.fastForward) this.audio.duck(0.04, 0.35); });
    this.addCue(T.detonate - 0.04, () => { if (!this.fastForward) this.audio.duck(1.0, 0.15); });
    this.RB(108.2, 0, 3.35, { kind: 'spiral', colors: [...COL.cyber], count: 480, scale: 1.18, life: 2.8, drag: 1.5, ringTilt: 0.42, sfx: 'bigboom', soundSize: 1.35 });
    this.sm(108.2, 108.62, 0.3);
    const pingDefs: [number, number, number][] = [[111.0, -0.55, 2.05], [111.25, 0.55, 2.5], [111.5, -0.55, 3.0], [111.75, 0.55, 3.5], [112.0, -0.55, 4.0], [112.25, 0.55, 4.5]];
    pingDefs.forEach(([t, x, y], i) => {
      this.B(t, { kind: 'star', colors: ['#FFFFFF', '#FFE9C9', '#BFEFFF'], count: 140, scale: 0.3 + i * 0.035, life: 1.5, gravity: 0.25, drag: 2.3, turbulence: 0.25, stretch: 0.03, size: 0.014, sfx: 'pop', soundSize: 0.42 }, x, y);
      this.addCue(t, () => this.playSfx('pop', { size: 0.5, pitch: 1.2 + i * 0.12, pan: x > 0 ? 0.4 : -0.4 }));
    });
    this.RB(113.7, 0, 3.35, { kind: 'saturn', colors: ['#6FE6FF', '#FFD9A0'], count: 440, scale: 1.05, life: 2.5, drag: 1.55, sfx: 'boom', soundSize: 1.05 });
    this.RB(114.7, -0.5, 3.5, { kind: 'doubleHelix', colors: ['#6FE6FF', '#FFD9A0'], count: 380, scale: 0.85, life: 2.5, drag: 1.55, sfx: 'boom', soundSize: 0.95 });
    this.RB(115.35, 0.5, 3.55, { kind: 'doubleHelix', colors: ['#8E9BFF', '#FFD9A0'], count: 380, scale: 0.85, life: 2.5, drag: 1.55, sfx: 'boom', soundSize: 0.95 });
    this.RB(116.45, 0, 3.35, { kind: 'spiral', colors: [...COL.cyber], count: 520, scale: 1.38, life: 2.9, drag: 1.45, ringTilt: 0.5, sfx: 'bigboom', soundSize: 1.5 });
    this.addCue(116.45, () => this.burst({ kind: 'ring', colors: ['#FFFFFF', '#BFEFFF'], count: 300, scale: 1.28, life: 2.5, drag: 1.5, ringTilt: 0.2, sfx: 'none' }, [0, 3.35, 0]));
    this.sm(116.45, 116.9, 0.3);
    this.crackleAt(116.75, 0, 3.35, 1.0);
    this.RB(118.1, -1.0, 3.3, { kind: 'peony', colors: ['#6FE6FF', '#BFF4FF'], count: 240, scale: 0.56, life: 2.0, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(118.32, 1.0, 3.4, { kind: 'peony', colors: ['#FFD9A0', '#FFE9C6'], count: 240, scale: 0.56, life: 2.0, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(118.54, 0, 2.55, { kind: 'peony', colors: ['#FFFFFF', '#BFEFFF'], count: 230, scale: 0.5, life: 2.0, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(118.76, 0.5, 4.2, { kind: 'peony', colors: ['#8E9BFF', '#BFF4FF'], count: 230, scale: 0.5, life: 2.0, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(118.98, -0.5, 4.2, { kind: 'peony', colors: ['#FFD9A0', '#FFE9C6'], count: 230, scale: 0.5, life: 2.0, drag: 1.7, sfx: 'boom', soundSize: 0.75 }, { dur: 0.45 });
    this.RB(120.0, 0, 3.4, { kind: 'chrysanthemum', colors: ['#FFFFFF', '#BFEFFF'], count: 540, scale: 1.15, life: 2.8, drag: 1.55, sfx: 'boom', soundSize: 1.15 });
    this.pistil(120.0, 0, 3.4, ['#FFD9A0'], 0.42);
    this.RB(121.8, -0.7, 3.6, { kind: 'crossette', colors: ['#6FE6FF', '#FFD9A0'], count: 28, scale: 0.9, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(122.6, 0.7, 3.6, { kind: 'crossette', colors: ['#8E9BFF', '#BFEFFF'], count: 28, scale: 0.9, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(124.2, 0, 3.35, { kind: 'spiral', colors: [...COL.cyber], count: 520, scale: 1.28, life: 2.8, drag: 1.45, ringTilt: 0.45, sfx: 'bigboom', soundSize: 1.45 });
    this.addCue(124.2, () => this.burst({ kind: 'ring', colors: ['#6FE6FF', '#FFFFFF'], count: 300, scale: 1.32, life: 2.5, drag: 1.5, ringTilt: 0.16, sfx: 'none' }, [0, 3.35, 0]));
    this.RB(125.4, 0, 3.45, { kind: 'peony', colors: ['#FFFFFF', '#FFD9A0'], count: 420, scale: 0.95, life: 2.4, drag: 1.55, glitter: 0.16, sfx: 'boom', soundSize: 1.05 });

    // ================= FINALE 130+ =================
    this.addCue(T.detonate, () => {
      const O: [number, number, number] = [SINGULARITY[0], SINGULARITY[1], SINGULARITY[2]];
      this.burst({ kind: 'peony', colors: ['#FFF6E6', '#FFE2B8'], count: 560, scale: 1.6, life: 3.3, drag: 1.35, turbulence: 0.34, stretch: 0.12, glitter: 0.18, sfx: 'bigboom', soundSize: 2.4 }, O);
      this.burst({ kind: 'willow', colors: [...COL.gold], count: 380, scale: 1.3, life: 4.2, gravity: 1.08, drag: 1.85, sfx: 'none' }, O);
      this.burst({ kind: 'ring', colors: ['#FFF1D6', '#FFD9A0'], count: 300, scale: 1.68, life: 2.8, drag: 1.42, ringTilt: 0.12, sfx: 'none' }, O);
      this.burst({ kind: 'ring', colors: ['#FFFFFF', '#FFE6C2'], count: 260, scale: 1.25, life: 2.4, drag: 2.6, stretch: 0.02, ringTilt: 0.5, ringRoll: 0.4, sfx: 'none' }, O);
      this.flashes.push({ t0: this.time, amount: 0.55, color: [1, 0.95, 0.85] });
      this.haptic([30, 40, 60]);
    });
    this.sm(T.detonate, T.detonate + 0.95, 0.2);
    this.crackleAt(131.55, 0, 3.45, 1.5);
    this.RB(132.5, -1.2, 3.2, { kind: 'peony', colors: [...COL.goldW], count: 300, scale: 0.82, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(132.7, 1.2, 3.3, { kind: 'peony', colors: [...COL.gold], count: 300, scale: 0.82, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(133.6, 0, 4.0, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 520, scale: 1.0, life: 2.8, drag: 1.6, sfx: 'boom', soundSize: 1.05 }, { actStart: T.finale });
    this.RB(134.0, -0.8, 3.5, { kind: 'willow', colors: [...COL.gold], count: 320, scale: 0.95, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(134.35, 0.8, 3.6, { kind: 'willow', colors: [...COL.gold], count: 320, scale: 0.95, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(134.8, 0, 4.05, { kind: 'ring', colors: [...COL.rose], count: 290, scale: 1.22, life: 2.5, drag: 1.5, ringTilt: 0.24, sfx: 'boom', soundSize: 1.0 }, { actStart: T.finale });
    this.RB(135.4, -1.1, 3.4, { kind: 'peony', colors: [...COL.rose], count: 300, scale: 0.86, life: 2.3, drag: 1.58, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(135.55, 1.1, 3.5, { kind: 'peony', colors: [...COL.azure], count: 300, scale: 0.86, life: 2.3, drag: 1.58, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(135.7, 0, 6.2, { kind: 'peony', colors: [...COL.goldW], count: 360, scale: 0.88, life: 2.5, drag: 1.52, glitter: 0.16, sfx: 'boom', soundSize: 1.1 }, { actStart: T.finale, dur: 0.55 });
    this.RB(136.7, 0, 6.28, { kind: 'crossette', colors: ['#FFD9A0', '#FF9DB0'], count: 28, scale: 0.86, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale, dur: 0.55 });
    this.RB(137.4, -1.15, 3.2, { kind: 'willow', colors: [...COL.gold], count: 300, scale: 0.85, life: 3.5, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(137.8, 1.15, 3.3, { kind: 'willow', colors: [...COL.gold], count: 300, scale: 0.85, life: 3.5, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(139.4, -1.15, 3.05, { kind: 'peony', colors: [...COL.coral], count: 260, scale: 0.68, life: 2.2, drag: 1.62, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale });
    this.RB(139.75, 1.15, 3.15, { kind: 'peony', colors: [...COL.gold], count: 260, scale: 0.68, life: 2.2, drag: 1.62, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale });
    this.RB(140.6, 0, 6.15, { kind: 'peony', colors: [...COL.goldW], count: 420, scale: 1.0, life: 2.7, drag: 1.5, glitter: 0.16, sfx: 'boom', soundSize: 1.1 }, { actStart: T.finale, dur: 1.0 });
    this.RB(141.6, -1.35, 4.85, { kind: 'peony', colors: [...COL.gold], count: 260, scale: 0.7, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale });
    this.RB(141.8, 1.35, 4.85, { kind: 'peony', colors: [...COL.rose], count: 260, scale: 0.7, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale });
    this.RB(142.0, 0, 6.25, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 420, scale: 0.95, life: 2.7, drag: 1.55, sfx: 'boom', soundSize: 1.05 }, { actStart: T.finale, dur: 1.0 });
    this.sm(141.8, 142.1, 0.35);
    this.RB(143.0, -1.25, 3.4, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 360, scale: 0.8, life: 2.6, drag: 1.62, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(143.15, 1.25, 3.5, { kind: 'chrysanthemum', colors: [...COL.rose], count: 360, scale: 0.8, life: 2.6, drag: 1.62, sfx: 'boom', soundSize: 0.95 }, { actStart: T.finale });
    this.RB(143.35, 0, 4.2, { kind: 'ring', colors: [...COL.gold], count: 300, scale: 1.42, life: 2.6, drag: 1.5, ringTilt: 0.15, sfx: 'boom', soundSize: 1.05 }, { actStart: T.finale, dur: 1.0 });
    // grand volley
    this.RB(144.0, -1.15, 3.2, { kind: 'peony', colors: [...COL.gold], count: 250, scale: 0.8, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale, dur: 0.5 });
    this.RB(144.06, 1.18, 3.3, { kind: 'peony', colors: [...COL.rose], count: 250, scale: 0.8, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale, dur: 0.5 });
    this.RB(144.12, -0.9, 5.7, { kind: 'peony', colors: [...COL.azure], count: 240, scale: 0.78, life: 2.4, drag: 1.55, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale, dur: 0.5 });
    this.RB(144.18, 0.9, 5.7, { kind: 'peony', colors: [...COL.gold], count: 240, scale: 0.78, life: 2.4, drag: 1.55, sfx: 'boom', soundSize: 0.85 }, { actStart: T.finale, dur: 0.5 });
    this.RB(144.24, 0, 6.35, { kind: 'peony', colors: [...COL.goldW], count: 420, scale: 1.0, life: 2.7, drag: 1.5, glitter: 0.18, sfx: 'bigboom', soundSize: 1.35 }, { actStart: T.finale, dur: 0.5 });
    this.sm(144.24, 144.68, 0.3);
    this.crackleAt(144.5, 0, 6.3, 1.3);
    this.RB(144.75, 0, 6.05, { kind: 'willow', colors: [...COL.gold], count: 360, scale: 1.1, life: 3.8, gravity: 1.1, drag: 1.9, sfx: 'boom', soundSize: 1.15 }, { actStart: T.finale, dur: 0.9 });
    this.RB(144.95, -1.3, 3.0, { kind: 'peony', colors: [...COL.rose], count: 250, scale: 0.74, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.8 }, { actStart: T.finale, dur: 0.45 });
    this.RB(145.15, 1.3, 3.1, { kind: 'peony', colors: [...COL.gold], count: 250, scale: 0.74, life: 2.3, drag: 1.6, sfx: 'boom', soundSize: 0.8 }, { actStart: T.finale, dur: 0.45 });
    this.RB(145.9, 0, 6.25, { kind: 'ring', colors: [...COL.gold, ...COL.rose], count: 300, scale: 1.15, life: 2.7, drag: 1.5, ringTilt: 0.18, sfx: 'boom', soundSize: 1.0 }, { actStart: T.finale, dur: 0.85 });
    this.RB(146.35, -1.2, 3.2, { kind: 'peony', colors: [...COL.gold], count: 240, scale: 0.62, life: 2.2, drag: 1.62, sfx: 'boom', soundSize: 0.8 }, { actStart: T.finale, dur: 0.45 });
    this.RB(146.6, 1.2, 3.35, { kind: 'peony', colors: [...COL.rose], count: 240, scale: 0.62, life: 2.2, drag: 1.62, sfx: 'boom', soundSize: 0.8 }, { actStart: T.finale, dur: 0.45 });

    // ================= VICTORIA HARBOUR GRAND FINALE (R2: pickets → fan → high burst → gold waterfall → closure) =================
    const F = { actStart: T.finale };
    // Wave A — sparse picket shots with air between them (tension before the wall)
    this.RB(146.98, -0.95, 5.98, { kind: 'peony', colors: [...COL.gold], count: 170, scale: 0.5, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.72 }, { ...F, dur: 0.55 });
    this.RB(147.1, 0.02, 6.2, { kind: 'peony', colors: [...COL.goldW], count: 180, scale: 0.54, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.72 }, { ...F, dur: 0.55 });
    this.RB(147.22, 0.96, 5.98, { kind: 'peony', colors: [...COL.gold], count: 170, scale: 0.5, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.72 }, { ...F, dur: 0.55 });

    // Wave B — alternating left / right fan (warm gold & rose), then two high rings
    this.RB(147.78, -1.36, 6.02, { kind: 'peony', colors: [...COL.rose], count: 280, scale: 0.78, life: 2.4, drag: 1.55, glitter: 0.18, sfx: 'boom', soundSize: 0.95 }, { ...F, dur: 0.45 });
    this.RB(147.92, 1.36, 6.02, { kind: 'peony', colors: [...COL.goldW], count: 280, scale: 0.78, life: 2.4, drag: 1.55, glitter: 0.18, sfx: 'boom', soundSize: 0.95 }, { ...F, dur: 0.45 });
    this.RB(148.06, -0.72, 6.6, { kind: 'peony', colors: [...COL.goldW], count: 270, scale: 0.74, life: 2.4, drag: 1.55, sfx: 'boom', soundSize: 0.85 }, { ...F, dur: 0.45 });
    this.RB(148.2, 0.72, 6.6, { kind: 'peony', colors: [...COL.rose], count: 270, scale: 0.74, life: 2.4, drag: 1.55, sfx: 'boom', soundSize: 0.85 }, { ...F, dur: 0.45 });
    this.RB(148.34, -0.9, 6.74, { kind: 'ring', colors: [...COL.gold], count: 210, scale: 0.62, life: 2.3, drag: 1.55, ringTilt: 0.28, turbulence: 0.16, sfx: 'none' }, { ...F, dur: 0.45 });
    this.RB(148.34, 0.9, 6.74, { kind: 'ring', colors: [...COL.gold], count: 210, scale: 0.62, life: 2.3, drag: 1.55, ringTilt: 0.28, turbulence: 0.16, sfx: 'none' }, { ...F, dur: 0.45 });

    // Wave C — one high central main burst with two low side supports
    this.RB(149.0, 0, 7.0, { kind: 'chrysanthemum', colors: [...COL.goldW, '#FFFFFF'], count: 420, scale: 1.0, life: 2.9, drag: 1.55, stretch: 0.16, glitter: 0.2, sfx: 'bigboom', soundSize: 1.55 }, { ...F, dur: 0.52 });
    this.RB(149.04, -1.34, 5.78, { kind: 'peony', colors: [...COL.gold], count: 230, scale: 0.64, life: 2.3, drag: 1.58, sfx: 'none' }, { ...F, dur: 0.5 });
    this.RB(149.04, 1.34, 5.78, { kind: 'peony', colors: [...COL.rose], count: 230, scale: 0.64, life: 2.3, drag: 1.58, sfx: 'none' }, { ...F, dur: 0.5 });
    this.RB(149.08, 0, 6.98, { kind: 'ring', colors: [...COL.gold, '#FFFFFF'], count: 230, scale: 0.95, life: 2.5, drag: 1.5, ringTilt: 0.18, turbulence: 0.15, sfx: 'none' }, { ...F, dur: 0.52 });
    this.sm(149.0, 149.34, 0.3);

    // Wave D — golden waterfall: six tall willows pouring across the full width
    const fall: [number, number, number][] = [[-1.4, 5.98, 0.86], [-0.84, 6.12, 0.9], [-0.28, 6.26, 0.96], [0.28, 6.26, 0.96], [0.84, 6.12, 0.9], [1.4, 5.98, 0.86]];
    fall.forEach(([fx, fy, fs], k) => {
      this.RB(150.08, fx, fy, {
        kind: 'willow', colors: k % 2 ? ['#FFE2B8', '#FFD08A'] : ['#FFD9A0', '#FFC470'], count: 250,
        scale: fs, life: 2.15, gravity: 1.25, drag: 2.05, stretch: 0.18, glitter: 0.18,
        sfx: k === 2 ? 'bigboom' : (k === 5 ? 'boom' : 'none'), soundSize: k === 2 ? 1.5 : 1.0,
      }, { ...F, dur: 0.55 });
    });
    this.crackleAt(150.38, 0, 6.25, 1.6);
    this.sm(150.08, 150.5, 0.28);

    // Wave E — three beats with strong scale contrast: low front row (151.12) → asymmetric fan (151.52) → ONE giant shell + full-width ring (152.05)
    const dimCols = (cols: string[]) => cols.map((c) => mixHex(c, '#262631', 0.4));
    // E1 — low front row, small shells (25–45% screen)
    this.RB(151.12, -1.44, 5.62, { kind: 'peony', colors: [...COL.goldW], count: 190, scale: 0.54, life: 1.08, drag: 1.58, glitter: 0.18, sfx: 'boom', soundSize: 0.95, flashStrength: 0.22 }, { ...F, dur: 0.46, x0: -1.62 });
    this.RB(151.12, -0.5, 5.74, { kind: 'peony', colors: [...COL.rose], count: 180, scale: 0.5, life: 1.08, drag: 1.58, sfx: 'none', flashStrength: 0.22 }, { ...F, dur: 0.46, x0: -0.42 });
    this.RB(151.13, 0.68, 5.68, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 200, scale: 0.54, life: 1.12, drag: 1.58, sfx: 'boom', soundSize: 0.95, flashStrength: 0.22 }, { ...F, dur: 0.46, x0: 0.52 });
    this.RB(151.13, 1.44, 5.58, { kind: 'peony', colors: [...COL.gold], count: 180, scale: 0.5, life: 1.08, drag: 1.58, sfx: 'none', flashStrength: 0.22 }, { ...F, dur: 0.46, x0: 1.6 });
    this.sm(151.12, 151.42, 0.34);
    // E2 — asymmetric mid-high fan + far dim stars for depth
    this.RB(151.46, -1.22, 6.4, { kind: 'willow', colors: [...COL.gold], count: 175, scale: 0.58, life: 1.28, drag: 1.9, gravity: 1.06, stretch: 0.17, sfx: 'boom', soundSize: 1.0, flashStrength: 0.22 }, { ...F, dur: 0.48, x0: -1.42 });
    this.RB(151.46, -0.26, 6.66, { kind: 'chrysanthemum', colors: [...COL.rose], count: 165, scale: 0.52, life: 1.05, drag: 1.55, sfx: 'none', flashStrength: 0.2 }, { ...F, dur: 0.48, x0: -0.15 });
    this.RB(151.48, 0.62, 6.58, { kind: 'peony', colors: [...COL.goldW], count: 155, scale: 0.5, life: 1.05, drag: 1.55, sfx: 'none', flashStrength: 0.2 }, { ...F, dur: 0.48, x0: 0.72 });
    this.RB(151.48, 1.34, 6.74, { kind: 'willow', colors: [...COL.gold], count: 170, scale: 0.56, life: 1.28, drag: 1.9, gravity: 1.06, stretch: 0.17, sfx: 'none', flashStrength: 0.22 }, { ...F, dur: 0.48, x0: 1.5 });
    this.RB(151.5, -1.72, 7.16, { kind: 'star', colors: dimCols(['#8AD2FF', '#FFFFFF']), count: 110, scale: 0.34, life: 1.55, drag: 1.6, turbulence: 0.14, sfx: 'none', flashStrength: 0.16 }, { ...F, dur: 0.46, x0: -1.56 });
    this.RB(151.5, 1.68, 7.22, { kind: 'star', colors: dimCols(['#FFD9A0', '#FFFFFF']), count: 110, scale: 0.32, life: 1.55, drag: 1.6, turbulence: 0.14, sfx: 'none', flashStrength: 0.16 }, { ...F, dur: 0.46, x0: 1.56 });
    this.sm(151.46, 151.78, 0.32);
    // E3 — the ONE giant shell (≈110–120% screen width) with a hollow core + oversized ring + two low supports
    this.RB(152.25, 0.08, 6.98, { kind: 'chrysanthemum', colors: [...COL.goldW, ...COL.gold], count: 285, scale: 1.46, life: 3.3, drag: 1.5, stretch: 0.15, glitter: 0.12, hollow: 0.58, flashStrength: 0.035, sfx: 'bigboom', soundSize: 1.75 }, { ...F, dur: 0.5, x0: 0.1 });
    this.RB(152.27, 0.08, 6.92, { kind: 'ring', colors: [...COL.gold, ...COL.goldW], count: 160, scale: 1.66, life: 2.9, drag: 1.42, ringTilt: 0.14, turbulence: 0.16, sfx: 'none', flashStrength: 0.01 }, { ...F, dur: 0.5, x0: 0.1 });
    // two lower side shells with a clear dark gap under the main burst
    this.RB(152.38, -1.66, 4.18, { kind: 'peony', colors: [...COL.rose], count: 150, scale: 0.42, life: 2.0, drag: 1.6, glitter: 0.16, sfx: 'none', flashStrength: 0.16 }, { ...F, dur: 0.5, x0: -1.72 });
    this.RB(152.48, 1.62, 4.26, { kind: 'peony', colors: [...COL.gold], count: 150, scale: 0.42, life: 2.0, drag: 1.6, glitter: 0.16, sfx: 'none', flashStrength: 0.16 }, { ...F, dur: 0.5, x0: 1.7 });
    // near-water batteries at the edges (strong reflections, readable separate small shells)
    this.RB(152.62, -1.68, 2.72, { kind: 'peony', colors: [...COL.goldW], count: 120, scale: 0.36, life: 1.9, drag: 1.65, sfx: 'pop', soundSize: 0.5, flashStrength: 0.14 }, { ...F, dur: 0.46, x0: -1.58 });
    this.RB(152.72, 1.64, 2.82, { kind: 'peony', colors: [...COL.rose], count: 120, scale: 0.36, life: 1.9, drag: 1.65, sfx: 'none', flashStrength: 0.14 }, { ...F, dur: 0.46, x0: 1.58 });
    this.crackleAt(152.58, 0, 6.8, 1.6);
    this.crackleAt(152.88, 0, 6.7, 1.2);
    this.addCue(152.4, () => this.arcFlash(0, 6.6, 0.15));
    this.sm(152.25, 152.92, 0.2);

    // Dark breath (≈0.55s of only falling embers) → afterglow willows return with the lettering
    this.RB(153.58, -0.58, 6.76, { kind: 'willow', colors: ['#FFE2B8', '#FFC470'], count: 250, scale: 0.72, life: 4.0, gravity: 1.05, drag: 1.9, stretch: 0.18, sfx: 'none' }, { ...F, dur: 0.46 });
    this.RB(153.58, 0.58, 6.76, { kind: 'willow', colors: ['#FFE2B8', '#FFC470'], count: 250, scale: 0.72, life: 4.0, gravity: 1.05, drag: 1.9, stretch: 0.18, sfx: 'none' }, { ...F, dur: 0.46 });
    this.RB(153.7, 0, 6.78, { kind: 'ring', colors: [...COL.gold, '#FFFFFF'], count: 200, scale: 0.8, life: 2.6, drag: 1.5, ringTilt: 0.2, turbulence: 0.14, sfx: 'pop', soundSize: 0.85 }, { ...F, dur: 0.46 });
  }

  /** A single brief light point with a tiny halo (marching ruler in W47). */
  private singlePoint(x: number, y: number, hex: string, size: number, life: number) {
    const c = hexToLinear(hex);
    this.renderer.sparks.spawn(1, (_i, s) => {
      s.x = x; s.y = y; s.z = 0; s.vx = 0; s.vy = 0.05; s.vz = 0;
      s.life = life; s.cool = 1; s.size = size; s.seed = Math.random();
      s.r = c[0]; s.g = c[1]; s.b = c[2]; s.turb = 0.02; s.drag = 0.4; s.grav = 0.02; s.buoy = 0; s.stretch = 0;
    });
    this.glows.push({ pos: [x, y, 0], color: c, size: 0.15, alpha0: 0.3, rays: 1, t0: this.time, life: 0.35 });
  }

  /** A thin arc of light points (lunar crescent accent for W14). */
  private yearArc(points: number, cx: number, cy: number, radius: number, a0: number, a1: number, hex: string, size: number, life: number) {
    const c = hexToLinear(hex);
    this.renderer.sparks.spawn(points, (i, s) => {
      const f = points > 1 ? i / (points - 1) : 0.5;
      const a = a0 + (a1 - a0) * f;
      s.x = cx + Math.cos(a) * radius + (Math.random() - 0.5) * 0.008;
      s.y = cy + Math.sin(a) * radius * 0.92 + (Math.random() - 0.5) * 0.008;
      s.z = 0;
      s.vx = 0; s.vy = 0.045 + Math.random() * 0.03; s.vz = 0;
      s.life = life * (0.85 + Math.random() * 0.25); s.cool = 1; s.size = size; s.seed = Math.random();
      s.r = c[0]; s.g = c[1]; s.b = c[2]; s.turb = 0.03; s.drag = 0.5; s.grav = 0.04; s.buoy = 0; s.stretch = 0;
    });
  }

  /** A row of slow drifting light points (used for the one-light-day ruler in W47). */
  private yearLine(points: number, x0: number, y0: number, x1: number, y1: number, hex: string, size: number, life: number) {
    const c = hexToLinear(hex);
    this.renderer.sparks.spawn(points, (i, s) => {
      const f = points > 1 ? i / (points - 1) : 0.5;
      s.x = x0 + (x1 - x0) * f + (Math.random() - 0.5) * 0.014;
      s.y = y0 + (y1 - y0) * f + (Math.random() - 0.5) * 0.014;
      s.z = 0;
      s.vx = 0; s.vy = 0.04 + Math.random() * 0.04; s.vz = 0;
      s.life = life * (0.82 + Math.random() * 0.3); s.cool = 1; s.size = size; s.seed = Math.random();
      s.r = c[0]; s.g = c[1]; s.b = c[2]; s.turb = 0.04; s.drag = 0.6; s.grav = 0.05; s.buoy = 0; s.stretch = 0;
    });
  }

  /** Extra full-screen flash used at the two biggest harbour volleys. */
  private arcFlash(x: number, y: number, amount: number) {
    this.flashes.push({ t0: this.time, amount, color: [1, 0.93, 0.84] });
    if (!this.fastForward) this.haptic([18, 24, 40]);
    void x; void y;
  }

  // ================= lifecycle =================
  private resetTransient() {
    this.renderer.resetTrails();
    this.renderer.sparks.clear();
    this.renderer.fluid.clear();
    this.renderer.fluid.enabled = false;
    this.renderer.ribbons.clear();
    this.rockets = [];
    this.scheduled = [];
    this.glows = [];
    this.flashes = [];
    this.artRibbonA = null; this.artRibbonB = null;
    this.press = null;
    this.dragFluid = false;
    this.fluidAcc = 0; this.fluidFreeAcc = 0; this.fluidSplatCount = 0;
    this.fusion = null;
    this.lastUserFire = -100; this.lastAmbient = -100;
  }

  /** Start the experience at a global timeline second (0 = 2026 chapter, YEAR_DUR+120 = direct to finale). */
  async startShow(globalStart = 0) {
    this.resetTransient();
    const g = Math.max(0, globalStart);
    this.started = true;
    this.playing = true;
    this.paused = false;
    this.showStartOffset = g;
    if (g < YEAR_DUR - 0.05) {
      this.phase = 'year';
      this.time = g;
      this.env.now = g;
      let lo = 0, hi = this.yearCues.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (this.yearCues[m].t < g - 1e-4) lo = m + 1; else hi = m; }
      this.yearCueCursor = lo;
      await this.audio.unlock();
      this.audio.startYearScore(g);
      return;
    }
    this.phase = 'main';
    const legacyStart = clamp(globalToLegacy(g), LEGACY_ACT1_START, T.free);
    this.time = legacyStart;
    this.env.now = this.time;
    this.actIdx = actIndexAt(legacyStart);
    let lo = 0, hi = this.cues.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.cues[m].t < legacyStart - 1e-4) lo = m + 1; else hi = m; }
    this.cueCursor = lo;
    await this.audio.unlock();
    this.audio.startScore(legacyStart);
    if (legacyStart >= T.free - 0.05) this.enterFreeMode();
  }

  pause() {
    if (!this.started || this.paused) return;
    this.paused = true;
    void this.audio.pause();
  }
  resume() {
    if (!this.started || !this.paused) return;
    this.paused = false;
    void this.audio.resume();
  }
  restart() {
    this.audio.stopAll();
    void this.startShow(0);
  }

  /** Debug: deterministically fast-forward to a global timeline second (pauses playback). */
  debugSeek(globalTarget: number) {
    const target = clamp(globalTarget, 0, TOTAL_DURATION + 30);
    this.resetTransient();
    this.started = true;
    this.playing = false;
    this.fastForward = true;
    let guard = 0;
    if (target < YEAR_DUR - 0.02) {
      this.phase = 'year';
      this.time = 0;
      this.env.now = 0;
      this.yearCueCursor = 0;
      while (this.time < target - 1e-4 && guard < 14000) {
        this.time += 1 / 30;
        if (this.time > target) this.time = target;
        this.env.now = this.time;
        while (this.yearCueCursor < this.yearCues.length && this.yearCues[this.yearCueCursor].t <= this.time + 1e-4) {
          this.yearCues[this.yearCueCursor++].fn();
        }
        this.processScheduled();
        this.stepRockets();
        this.renderer.update(1 / 30, this.time, defaultForces(), 1 / 30);
        guard++;
      }
      this.fastForward = false;
      this.playing = false;
      return;
    }
    const legacyTarget = clamp(globalToLegacy(target), LEGACY_ACT1_START, 240);
    const idx = actIndexAt(legacyTarget);
    const start = Math.max(LEGACY_ACT1_START, ACTS[idx].start);
    this.phase = 'main';
    this.time = start;
    this.env.now = start;
    this.actIdx = idx;
    let lo = 0, hi = this.cues.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.cues[m].t < start - 1e-4) lo = m + 1; else hi = m; }
    this.cueCursor = lo;
    while (this.time < legacyTarget - 1e-4 && guard < 8000) {
      this.time += (1 / 30) * this.timeScale(this.time);
      if (this.time > legacyTarget) this.time = legacyTarget;
      this.env.now = this.time;
      this.processCuesAndSchedules();
      this.stepRockets();
      this.stepFluid(1 / 30);
      this.stepHeroRibbons(1 / 30);
      if (this.time >= T.free) this.stepFree(1 / 30);
      this.renderer.update((1 / 30) * this.timeScale(this.time), this.time, this.computeForces(this.time), 1 / 30);
      guard++;
    }
    this.fastForward = false;
    this.playing = false;
  }

  timeScale(t: number): number {
    let f = 1;
    for (const s of this.slowmos) {
      if (t >= s.t0 && t <= s.t1) {
        const edge = 0.14;
        const k = Math.min(1, Math.min((t - s.t0) / edge, (s.t1 - t) / edge + 0.25));
        f = Math.min(f, 1 - (1 - s.factor) * clamp(k, 0, 1));
      }
    }
    return f;
  }

  private processCuesAndSchedules() {
    while (this.cueCursor < this.cues.length && this.cues[this.cueCursor].t <= this.time + 1e-4) {
      const c = this.cues[this.cueCursor++];
      c.fn();
    }
    this.processScheduled();
  }

  private processScheduled() {
    if (!this.scheduled.length) return;
    const due = this.scheduled.filter((s) => s.at <= this.time + 1e-4);
    if (!due.length) return;
    this.scheduled = this.scheduled.filter((s) => s.at > this.time + 1e-4);
    due.sort((a, b) => a.at - b.at);
    for (const s of due) s.fn();
  }

  // ================= stepping =================
  step(dtReal: number) {
    this.lastDtReal = dtReal;
    this.swayX += (this.swayTarget - this.swayX) * Math.min(1, dtReal * 3.0);
    if (!this.started || !this.playing || this.paused) return;
    dtReal = Math.min(dtReal, 0.05);
    if (this.phase === 'year') { this.stepYear(dtReal); return; }
    const ts = this.timeScale(this.time);
    const dtShow = dtReal * ts;
    const prevTime = this.time;
    this.time += dtShow;
    this.env.now = this.time;
    if (this.time >= T.free && prevTime < T.free) this.enterFreeMode();
    this.processCuesAndSchedules();
    this.updateFreeInput(dtReal);
    this.stepRockets();
    this.stepFluid(dtShow);
    this.stepHeroRibbons(dtShow);
    if (this.time >= T.free) this.stepFree(dtShow);
    this.renderer.update(dtShow, this.time, this.computeForces(this.time), dtReal);
  }

  private enterFreeMode() {
    this.audio.startFreeMusic();
    this.audio.duck(1.0, 0.8);
    if (!this.renderer.fluid.enabled) {
      this.renderer.fluid.clear();
      this.renderer.fluid.enabled = true;
    }
    this.lastAmbient = this.time;
  }

  private stepRockets() {
    for (const r of this.rockets) {
      if (r.done) continue;
      const u = clamp((this.time - r.t0) / r.dur, 0, 1);
      const k = 1 - Math.pow(1 - u, 1.7);
      const y = r.y0 + (r.y1 - r.y0) * k;
      const x = r.x0 + (r.x1 - r.x0) * (1 - Math.pow(1 - u, 1.35)) + Math.sin(u * 7.0 + r.seed) * 0.03 * (1 - u * 0.5);
      r.cx = x; r.cy = y; r.cu = u;
      if (u >= 1) { r.ribbon?.stop(); r.done = true; }
      else r.ribbon?.push(x, y, 0);
    }
    if (this.rockets.length > 20) this.rockets = this.rockets.filter((r) => !r.done || this.time - (r.t0 + r.dur) < 1.4);
  }

  private stepHeroRibbons(dt: number) {
    this.heroSparkAcc += dt;
    const emitSpark = (x: number, y: number, tint: [number, number, number]) => {
      this.renderer.sparks.spawn(1, (_i, s) => {
        s.x = x + (Math.random() - 0.5) * 0.02; s.y = y + (Math.random() - 0.5) * 0.02; s.z = 0;
        s.vx = (Math.random() - 0.5) * 0.12; s.vy = -0.08 - Math.random() * 0.12; s.vz = 0;
        s.life = 0.7 + Math.random() * 0.5; s.cool = 1; s.size = 0.0075; s.seed = Math.random();
        s.r = tint[0]; s.g = tint[1]; s.b = tint[2];
        s.turb = 0.5; s.drag = 1.4; s.grav = 0.15; s.buoy = 0; s.stretch = 0.025;
      });
    };
    const t = this.time;
    if (t >= 11.0 && t <= 15.1 && this.artRibbonA) {
      const v = clamp((t - 11.0) / 4.1, 0, 1);
      const th = lerp(2.95, 0.62, 1 - Math.pow(1 - v, 1.3));
      const x = 0.55 + 1.32 * Math.cos(th), y = 3.28 + 1.32 * Math.sin(th) * 0.5;
      this.artRibbonA.push(x, y, 0.05);
      if (this.heroSparkAcc > 0.045) emitSpark(x, y, [0.62, 0.8, 1.0]);
    }
    if (t >= 18.9 && t <= 21.6 && this.artRibbonB) {
      const v = clamp((t - 18.9) / 2.7, 0, 1);
      const th = lerp(-0.75, -2.25, v);
      const x = 0.55 + 1.32 * Math.cos(th), y = 3.28 + 1.32 * Math.sin(th) * 0.5;
      this.artRibbonB.push(x, y, 0.05);
      if (this.heroSparkAcc > 0.045) emitSpark(x, y, [0.72, 0.86, 1.0]);
    }
    if (this.heroSparkAcc > 0.045) this.heroSparkAcc = 0;
  }

  private stepFluid(dt: number) {
    const t = this.time;
    const fluid = this.renderer.fluid;
    // Act 5 fluid window
    if (t >= 103.9 && t < 129.9) {
      if (!fluid.enabled && t >= 104.05) { fluid.clear(); fluid.enabled = true; this.fluidAcc = 0; this.fluidSplatCount = 0; }
      if (fluid.enabled) {
        const env = smoothstep(104.0, 108.0, t) * (1 - smoothstep(125.6, 129.0, t));
        const rate = 13 * env;
        this.fluidAcc += dt * rate;
        const c = this.projectUv(this.currentCam(), 0, 3.35);
        while (this.fluidAcc >= 1) {
          this.fluidAcc -= 1;
          const k = this.fluidSplatCount++;
          const a = t * 1.75 + k * 2.39996;
          const rad = 0.05 + 0.03 * Math.sin(t * 0.6 + k * 0.7);
          const px = c[0] + Math.cos(a) * rad * 0.72;
          const py = c[1] + Math.sin(a) * rad * 0.5;
          const phase = Math.floor(t / 1.7) % 2;
          const pal = phase === 0 ? [1.0, 0.64, 0.26] : [0.08, 0.62, 1.0];
          const tint = k % 5 === 4 ? [0.82, 0.86, 1.0] : pal;
          const b = 0.09 * env;
          fluid.splat(px, py, (-Math.sin(a) * 0.5 - Math.cos(a) * 0.12) * env, (Math.cos(a) * 0.5 - Math.sin(a) * 0.12) * env, tint[0] * b, tint[1] * b, tint[2] * b, 0.00082);
        }
      }
    } else if (fluid.enabled && t < T.free) {
      fluid.enabled = false;
      fluid.clear();
    }
    // Free mode fluid: gentle ambient + user strokes
    if (t >= T.free && fluid.enabled) {
      this.fluidFreeAcc += dt;
      if (this.fluidFreeAcc > 0.16) {
        this.fluidFreeAcc = 0;
        const k = this.fluidSplatCount++;
        const px = 0.5 + Math.cos(k * 1.7) * 0.22 + Math.sin(k * 0.63) * 0.08;
        const py = 0.18 + (0.5 + 0.5 * Math.sin(k * 0.9)) * 0.5;
        const col = this.lastPalette;
        const b = 0.045;
        fluid.splat(px, py, Math.cos(k * 1.3) * 0.16, 0.12 + Math.sin(k * 0.7) * 0.08, col[0] * b, col[1] * b, col[2] * b, 0.0022);
      }
    }
  }

  private stepFree(dt: number) {
    // Note: intentional local copies
    void dt;
  }

  // ambient fireworks in free mode are handled via updateFreeInput/time checks
  private ambientFire() {
    const palettes = [COL.gold, COL.goldW, COL.rose, COL.azure, COL.emerald, COL.champagne, COL.violet, COL.cyan];
    const kinds: ShellDef['kind'][] = ['peony', 'chrysanthemum', 'willow', 'ring', 'spiral', 'saturn', 'crossette', 'doubleHelix'];
    const col = palettes[Math.floor(Math.random() * palettes.length)];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const side = Math.random() < 0.5 ? -1 : 1;
    const low = Math.random() < 0.3;
    const x = side * (low ? 1.3 + Math.random() * 0.25 : 1.22 + Math.random() * 0.4);
    const y = low ? 3.0 + Math.random() * 0.5 : 5.05 + Math.random() * 0.75;
    const def: ShellDef = { kind, colors: [...col], count: kind === 'crossette' ? 26 : 320, scale: low ? 0.44 : (kind === 'willow' ? 0.62 : 0.54 + Math.random() * 0.24), life: kind === 'willow' ? 3.2 : 2.4, drag: kind === 'willow' ? 1.95 : undefined, gravity: kind === 'willow' ? 1.1 : undefined, sfx: kind === 'ring' ? 'pop' : 'boom', soundSize: 0.8 };
    const dur = 0.8 + Math.random() * 0.25;
    this.launchRocket(this.time, dur, x * 0.75, 0.05, x, y, undefined, col[0]);
    this.schedule(dur, () => this.burst(def, [x, y, 0]));
  }

  private computeForces(t: number): SparkForces {
    const f = defaultForces();
    if (t >= 103.8 && t < 131.0) {
      const env = smoothstep(104, 107.5, t) * (1 - smoothstep(125.6, 129.0, t));
      f.vortex = [VORTEX_CENTER[0], VORTEX_CENTER[1], VORTEX_CENTER[2], 0.34 * env];
      f.sink = [VORTEX_CENTER[0], VORTEX_CENTER[1], VORTEX_CENTER[2], 0.08 * env];
      const col = smoothstep(126.3, 129.1, t);
      f.attractor = [SINGULARITY[0], SINGULARITY[1], SINGULARITY[2]];
      f.attractorAmt = 4.0 * Math.pow(col, 1.6);
      f.curl = 0.55 + 0.4 * env;
    }
    return f;
  }

  // ================= user interaction =================
  onPointerDown(px: number, py: number) {
    this.swayTarget = (px / this.cssW - 0.5) * 2;
    if (this.fastForward) return;
    const t = this.time;
    const cam = this.currentCam();
    if (this.started && !this.freeActive()) {
      // during show: only stir fluid when available
      if (this.renderer.fluid.enabled) {
        this.dragFluid = true;
        const [wx, wy] = this.screenToWorld(px, py, cam);
        this.splatWorldDrag(wx, wy, 0, 0);
      }
      return;
    }
    if (!this.freeActive()) return;
    this.press = { x0: px, y0: py, t0: performance.now(), lx: px, ly: py, moved: 0, charging: false, charge: 0, fluidAcc: 0, sparkAcc: 0 };
    if (this.renderer.fluid.enabled) {
      const [wx, wy] = this.screenToWorld(px, py, cam);
      this.splatWorldDrag(wx, wy, 0, 0);
    }
  }

  onPointerMove(px: number, py: number) {
    this.swayTarget = clamp((px / this.cssW - 0.5) * 2, -1, 1);
    if (this.fastForward) return;
    const cam = this.currentCam();
    const p = this.press;
    if (p) {
      const dx = px - p.lx, dy = py - p.ly;
      p.moved += Math.hypot(dx, dy);
      p.lx = px; p.ly = py;
    }
    const dragging = p || this.dragFluid;
    if (dragging && this.renderer.fluid.enabled) {
      const [wx, wy] = this.screenToWorld(px, py, cam);
      const [x0, y0] = p ? [p.lx - (px - p.lx), p.ly - (py - p.ly)] : [px, py];
      void x0; void y0;
      this.splatWorldDrag(wx, wy, dxOrZero(p), dyOrZero(p));
    }
  }

  onPointerUp(px: number, py: number) {
    this.dragFluid = false;
    const p = this.press;
    if (!p) return;
    this.press = null;
    if (this.fastForward) return;
    this.hooks.onCharge?.(0, false);
    const cam = this.currentCam();
    const [wx, wy] = this.screenToWorld(px, py, cam);
    const dur = (performance.now() - p.t0) / 1000;
    if (!this.freeActive()) return;
    if (p.charging) {
      const full = p.charge >= 0.995;
      this.megaFire(wx, wy, 0.8 + 0.8 * p.charge, full);
    } else if (p.moved < 18 && dur < 0.55) {
      this.tapFire(wx, wy);
    } else if (p.moved >= 60) {
      this.gestureFire(wx, wy);
    }
  }

  onPointerCancel() {
    this.press = null;
    this.dragFluid = false;
    this.hooks.onCharge?.(0, false);
  }

  freeActive() { return this.started && this.time >= T.free - 0.05; }
  get charge(): number { return this.press?.charging ? this.press.charge : 0; }
  get chargeHolding(): boolean { return !!this.press?.charging; }

  private splatWorldDrag(wx: number, wy: number, _dx: number, _dy: number) {
    const cam = this.currentCam();
    const uv = this.projectUv(cam, wx, wy);
    const pal = this.lastPalette;
    const b = 0.08;
    this.renderer.fluid.splat(uv[0], uv[1], Math.cos(this.time * 2.1) * 0.12, 0.12, pal[0] * b, pal[1] * b, pal[2] * b, 0.0014);
  }

  private updateFreeInput(dtReal: number) {
    const t = this.time;
    const cam = this.currentCam();
    // ambient shells when idle
    if (this.freeActive() && t > this.aiQuietUntil && t - this.lastUserFire > 1.5 && t - this.lastAmbient > 1.75) {
      this.lastAmbient = t;
      this.ambientFire();
    }
    // charge logic
    const p = this.press;
    if (p && this.freeActive()) {
      const held = (performance.now() - p.t0) / 1000;
      if (held > 0.3) {
        p.charging = true;
        p.charge = clamp((held - 0.3) / 0.95, 0, 1);
        this.hooks.onCharge?.(p.charge, true);
        // sparkle feedback at pointer
        const [wx, wy] = this.screenToWorld(p.lx, p.ly, cam);
        p.sparkAcc += dtReal;
        if (p.sparkAcc > 0.035) {
          p.sparkAcc = 0;
          const col = this.lastPalette;
          const tNow = this.time;
          this.renderer.sparks.spawn(1, (_i, s) => {
            const a = Math.random() * 6.283;
            s.x = wx + Math.cos(a) * 0.06; s.y = Math.max(0.3, wy + Math.sin(a) * 0.06); s.z = 0;
            s.vx = -Math.sin(a) * 0.5; s.vy = Math.cos(a) * 0.5 + 0.2; s.vz = 0;
            s.life = 0.45 + 0.2 * p.charge; s.cool = 1; s.size = 0.008 + 0.006 * p.charge; s.seed = Math.random();
            s.r = 1; s.g = 0.86; s.b = 0.64; s.turb = 0.4; s.drag = 1.8; s.grav = 0.1; s.buoy = 0; s.stretch = 0.03;
          });
          void tNow;
        }
      }
    }
    // fluid drag while charging
    if (p && p.charging && this.renderer.fluid.enabled) {
      p.fluidAcc += dtReal;
      if (p.fluidAcc > 0.05) {
        p.fluidAcc = 0;
        const [wx, wy] = this.screenToWorld(p.lx, p.ly, cam);
        const uv = this.projectUv(cam, wx, wy);
        const col = this.lastPalette; const b = 0.075;
        this.renderer.fluid.splat(uv[0], uv[1], Math.sin(t * 1.7) * 0.15, 0.1 + Math.cos(t * 1.3) * 0.1, col[0] * b, col[1] * b, col[2] * b, 0.0014);
      }
    }
  }

  private pickFreeDef(): ShellDef {
    const specs: { kind: ShellDef['kind']; colors: string[]; scale: number }[] = [
      { kind: 'peony', colors: [...COL.gold], scale: 0.92 },
      { kind: 'willow', colors: [...COL.goldW], scale: 1.0 },
      { kind: 'chrysanthemum', colors: [...COL.rose], scale: 0.9 },
      { kind: 'ring', colors: [...COL.azure], scale: 0.92 },
      { kind: 'spiral', colors: [...COL.emerald, ...COL.gold], scale: 0.95 },
      { kind: 'heart', colors: [...COL.rose], scale: 0.86 },
      { kind: 'saturn', colors: [...COL.violet, ...COL.gold], scale: 0.88 },
      { kind: 'crossette', colors: ['#FFD9A0', '#FF9DB0'], scale: 0.9 },
      { kind: 'doubleHelix', colors: [...COL.cyan], scale: 0.9 },
      { kind: 'star', colors: [...COL.goldW], scale: 0.8 },
    ];
    const sp = specs[this.freeCounter++ % specs.length];
    const def: ShellDef = { kind: sp.kind, colors: sp.colors, scale: sp.scale, count: sp.kind === 'crossette' ? 28 : 380, life: sp.kind === 'willow' ? 3.6 : 2.5, sfx: 'boom', soundSize: 1.0 };
    if (sp.kind === 'willow') { def.drag = 1.95; def.gravity = 1.1; }
    this.lastPalette = hexToLinear(sp.colors[0]);
    return def;
  }

  private tapFire(wx: number, wy: number) {
    const def = this.pickFreeDef();
    this.userFire(def, wx, wy, 0.62 + 0.04 * clamp(wy, 1, 6));
  }

  private gestureFire(wx: number, wy: number) {
    const def: ShellDef = { kind: 'spiral', colors: [...COL.cyan], count: 420, scale: 1.0, life: 2.6, drag: 1.5, ringTilt: 0.45, sfx: 'boom', soundSize: 1.05 };
    this.lastPalette = hexToLinear(def.colors[0]);
    this.userFire(def, wx, wy, 0.6);
  }

  userFire(def: ShellDef, wx: number, wy: number, dur: number, sync = true, full = false) {
    const x = clamp(wx, -1.55, 1.55);
    const y = clamp(wy, 1.5, 6.1);
    this.lastUserFire = this.time;
    this.aiQuietUntil = Math.max(this.aiQuietUntil, this.time + 2.2);
    this.lastPalette = hexToLinear(def.colors[0] ?? '#FFD9A0');
    this.launchRocket(this.time, dur, clamp(x * 0.78, -1.5, 1.5), 0.05, x, y, { width: 0.021 + (full ? 0.012 : 0), tint: hexToLinear(def.colors[0] ?? '#FFD9A0'), alpha: 0.95, heat: 1, life: 0.6 }, def.colors[0]);
    if (sync) this.hooks.onLocalFire?.(def, x, y, dur, full);
    this.schedule(dur, () => {
      this.burst(def, [x, y, 0]);
    });
  }

  private megaFire(wx: number, wy: number, scale: number, full: boolean) {
    const x = clamp(wx, -1.5, 1.5);
    const y = clamp(wy + 0.25, 1.6, 6.0);
    const dur = 0.66 + 0.05 * y;
    this.lastUserFire = this.time;
    const pal = full ? COL.fusion : COL.gold;
    this.lastPalette = hexToLinear(pal[0]);
    this.launchRocket(this.time, dur, x * 0.78, 0.05, x, y, { width: full ? 0.036 : 0.027, tint: hexToLinear(pal[0]), alpha: 1, heat: 1, life: 0.75 }, pal[0]);
    const mainDef: ShellDef = { kind: full ? 'spiral' : 'peony', colors: [...pal], count: full ? 560 : Math.round(320 + 180 * scale), scale: 0.95 * scale, life: 2.8, drag: 1.48, glitter: 0.16, sfx: 'bigboom', soundSize: full ? 1.7 : 1.3 };
    if (full) this.hooks.onLocalFire?.(mainDef, x, y, dur, true);
    this.schedule(dur, () => {
      const apex = this.time;
      this.burst(mainDef, [x, y, 0]);
      this.burst({ kind: 'ring', colors: full ? [...COL.gold, ...COL.rose] : [...COL.goldW], count: 300, scale: 1.0 * scale, life: 2.6, drag: 1.5, ringTilt: 0.22, sfx: 'none' }, [x, y, 0]);
      if (full) {
        this.burst({ kind: 'willow', colors: [...COL.gold], count: 360, scale: 1.15 * scale, life: 3.8, gravity: 1.08, drag: 1.9, sfx: 'none' }, [x, y, 0]);
        this.burst({ kind: 'heart', colors: [...COL.rose], count: 300, scale: 1.0, life: 2.5, drag: 1.55, sfx: 'none' }, [x, y, 0]);
        this.burst({ kind: 'crossette', colors: ['#FFE6C2', '#8FE9FF'], count: 26, scale: 0.95, life: 2.0, drag: 1.5, sfx: 'none' }, [x, y, 0]);
        this.slowmos.push({ t0: apex, t1: apex + 0.46, factor: 0.25 });
        this.flashes.push({ t0: apex, amount: 0.28, color: [1, 0.92, 0.82] });
        this.haptic([20, 30, 45]);
      }
    });
  }

  /** AI director fires a custom spec into the upper sky so it frames the 2027 lettering. */
  aiFire(def: ShellDef, wx = 0, wy = 6.15) {
    if (!this.started) return;
    if (!this.freeActive() && this.time < T.finale) return;
    this.freeCounter = 0;
    this.lastUserFire = this.time;
    const x = clamp(wx, -0.55, 0.55);
    const y = clamp(wy, 5.7, 6.35);
    const safeDef: ShellDef = { ...def, scale: Math.min(1.12, def.scale ?? 1), count: Math.min(540, def.count ?? 380) };
    const dur = 0.78;
    this.aiQuietUntil = this.time + 4.0;
    this.launchRocket(this.time, dur, x * 0.6, 0.05, x, y, { width: 0.026, tint: hexToLinear(safeDef.colors[0] ?? '#FFE2B8'), alpha: 0.95, heat: 1, life: 0.65 }, safeDef.colors[0]);
    this.hooks.onLocalFire?.(safeDef, x, y, dur, false);
    this.schedule(dur, () => {
      this.burst(safeDef, [x, y, 0]);
      if (safeDef.kind !== 'ring' && safeDef.kind !== 'crossette') {
        this.burst({ kind: 'ring', colors: [safeDef.colors[0] ?? '#FFE2B8', '#FFFFFF'], count: 230, scale: 0.84 * (safeDef.scale ?? 1), life: 2.4, drag: 1.5, ringTilt: 0.24, sfx: 'none' }, [x, y, 0]);
      }
    });
  }

  /** Remote peer's fired shell. delay = seconds until apex. */
  receiveFirework(def: ShellDef, wx: number, wy: number, delay = 0.75) {
    if (!this.freeActive()) return;
    if (delay <= 0) { this.burst(def, [wx, wy, 0]); return; }
    this.launchRocket(this.time, delay, clamp(wx * 0.78, -1.5, 1.5), 0.05, wx, wy, { width: 0.02, tint: hexToLinear(def.colors[0] ?? '#FFD9A0'), alpha: 0.9, heat: 1, life: 0.55 }, def.colors[0]);
    this.schedule(delay, () => this.burst(def, [wx, wy, 0]));
  }

  /** Long-press resonance fusion (both sides trigger locally). */
  triggerFusion() {
    if (!this.freeActive()) return;
    this.fusion = { t0: this.time };
    const O: [number, number, number] = [0, 4.15, 0];
    this.burst({ kind: 'spiral', colors: [...COL.fusion], count: 520, scale: 1.5, life: 3.1, drag: 1.4, turbulence: 0.32, stretch: 0.12, ringTilt: 0.4, sfx: 'bigboom', soundSize: 2.0 }, O);
    this.addFusionBursts(O);
    this.slowmos.push({ t0: this.time, t1: this.time + 0.6, factor: 0.22 });
    this.flashes.push({ t0: this.time, amount: 0.4, color: [1, 0.92, 0.86] });
    this.haptic([25, 35, 25, 55]);
  }
  private addFusionBursts(O: [number, number, number]) {
    this.burst({ kind: 'ring', colors: ['#FFE2B8', '#FF9DB0'], count: 320, scale: 1.5, life: 2.9, drag: 1.42, ringTilt: 0.12, sfx: 'none' }, O);
    this.burst({ kind: 'ring', colors: ['#8FE9FF', '#FFE2B8'], count: 300, scale: 1.15, life: 2.6, drag: 1.5, ringTilt: 0.55, ringRoll: 0.5, sfx: 'none' }, O);
    this.burst({ kind: 'heart', colors: ['#FF9DB0', '#FFE2B8'], count: 420, scale: 1.25, life: 2.9, drag: 1.45, sfx: 'none' }, O);
    this.burst({ kind: 'willow', colors: [...COL.gold], count: 340, scale: 1.2, life: 4.0, gravity: 1.05, drag: 1.85, sfx: 'none' }, O);
    this.burst({ kind: 'crossette', colors: ['#FFE6C2', '#8FE9FF'], count: 30, scale: 1.0, life: 2.0, drag: 1.5, sfx: 'none' }, O);
  }

  // ================= frame construction =================
  buildFrame(): FrameState {
    if (this.started && this.phase === 'year') return this.buildYearFrame();
    const t = this.time;
    const realT = this.started ? t : (performance.now() / 1000) % 120;
    const f = defaultFrame();
    f.time = this.started ? t : realT;
    f.realDtSafe = this.lastDtReal;
    const u = actIndexAt(t);
    this.actIdx = u;
    const cam = this.currentCam();
    cam.x += this.swayX * 0.07;
    f.cam = cam;
    const stars: StarState = { ...f.stars };
    const post: PostState = defaultPost();
    const bodies: BodyState = {};
    const formations: FormationParams[] = [];
    const glowsOut: GlowItem[] = [];
    let fluidGain = 0;
    let sparkOpts = { sizeScale: 1, stretchScale: 1, gain: 1 };
    let trail = { tau: 0.56, soft: 0.32, drift: [0, 0] as [number, number] };
    let photo: { alpha: number; glow: number } | null = null;
    let skylineVal = 0;
    const center: [number, number, number] = [0, 3.45, 0];

    const mkForm = (over: Partial<FormationParams>): FormationParams => ({
      layerA: 0, layerB: 0, mix: 0, mixSpread: 0.5, breath: 0.02, spread: 0, sizeScale: 1, swirl: 0, collapse: 0,
      center, colA: [1, 0.86, 0.64], colB: [1, 0.93, 0.82], bright: 0.9, twinkle: 0.35, glintFrac: 0.05, ...over,
    });

    // ---- base star/emblem glow from recent flashes ----
    for (const g of this.glows) {
      const age = t - g.t0;
      if (age < 0 || age > g.life) continue;
      const k = Math.pow(1 - age / g.life, 2);
      glowsOut.push({ pos: g.pos, color: g.color, size: g.size, alpha: g.alpha0 * k, rays: g.rays });
    }
    this.glows = this.glows.filter((g) => t - g.t0 < g.life + 0.2);
    this.flashes = this.flashes.filter((fl) => t - fl.t0 < 1.3);

    // ===================== ACT SPECIFIC =====================
    if (t < 10) {
      // PROLOGUE
      const s = clamp(t / 10, 0, 1);
      const ta = this.started ? t : realT;
      cam.y += 0.04 * Math.sin(ta * 0.35);
      cam.dist *= lerp(1.025, 1.0, smoothstep(0, 5.5, ta));
      stars.intensity = this.started ? 0.42 + 0.58 * smoothstep(0.2, 3.0, t) : 0.85;
      stars.twinkle = this.started ? 0.8 : 0.9;
      stars.parallax = [this.swayX * 0.012, -cam.y * 0.004];
      formations.push(mkForm({
        layerA: SHAPE_INDEX.dust, layerB: SHAPE_INDEX.dust, mix: 0, breath: 0.24, spread: 0,
        sizeScale: 0.72, bright: this.started ? 0.28 * smoothstep(0.0, 3.0, t) : 0.34, colA: [1, 0.72, 0.42], colB: [1, 0.56, 0.26],
        twinkle: 0.9, glintFrac: 0.05, swirl: ta * 0.03,
      }));
      trail.tau = 0.86; trail.soft = 0.34;
      post.bloomStrength = 0.95; post.reflect = 0.68; post.ripple = 0.65;
      if (!this.started) {
        f.dial = { progress: (realT * 1.1) % YEAR_WEEKS_COUNT, alpha: 0.7, center: [0, 1.06], rxWorld: DIAL_RX * 0.86, ryWorld: DIAL_RY * 0.86, colors: this.dialColors, pulse: 1.0 };
      }
      void s;
    } else if (t < 35) {
      // ACT 1 — ARTEMIS II
      const uu = t - 10;
      const bo = smoothstep(15.2, 15.55, t) * (1 - smoothstep(18.7, 18.98, t));
      const dim = 1 - 0.93 * bo;
      cam.y += 0.12 * smoothstep(0, 6, uu) - 0.05 * smoothstep(23, 27, uu);
      cam.dist *= 1 - 0.03 * smoothstep(0, 5, uu) + 0.02 * smoothstep(23, 27, uu);
      stars.intensity = (0.86 + 0.12 * smoothstep(12, 20, t)) * dim;
      stars.twinkle = 0.65;
      stars.parallax = [this.swayX * 0.012, 0.0];
      stars.tint = [0.84, 0.9, 1.0]; stars.tint2 = [1, 0.88, 0.72];
      const mAppear = smoothstep(10.0, 11.0, t);
      const mMove = easeOutCubic(clamp((t - 10.1) / 3.2, 0, 1));
      const mFade = 1 - smoothstep(33.3, 35.0, t);
      if (mAppear * mFade > 0.001) {
        bodies.moon = {
          world: [0.55, lerp(1.15, 3.28, mMove)], radius: 1.3,
          light: [-0.62, 0.42, 0.68], intensity: mAppear * mFade * (1 - 0.86 * bo) * 0.92,
          earthshine: 0.85 + 0.5 * bo,
        };
      }
      const eAppear = smoothstep(10.8, 12.2, t) * mFade;
      if (eAppear > 0.001) {
        bodies.earth = { world: [-1.2, 4.5], radius: 0.27, light: [0.55, 0.28, 0.8], intensity: eAppear * (1 - 0.8 * bo) * 0.85 };
      }
      const mixO = smoothstep(12.3, 16.2, t);
      formations.push(mkForm({
        layerA: SHAPE_INDEX.dust, layerB: SHAPE_INDEX.orbit, mix: mixO, mixSpread: 0.45, breath: 0.03,
        spread: 0.0, sizeScale: 0.92, bright: 0.62 * smoothstep(12.0, 13.5, t) * (1 - smoothstep(33.3, 34.9, t)) * (1 - 0.94 * bo),
        colA: [0.82, 0.9, 1.0], colB: [0.88, 0.93, 1.0], twinkle: 0.45, glintFrac: 0.07, swirl: 0.05 * Math.sin(uu * 0.3),
      }));
      trail.tau = 0.8; trail.soft = 0.34;
      post.bloomStrength = 0.9; post.reflect = 0.64 * (1 - 0.7 * bo); post.exposure = 1 - 0.18 * bo;
      post.saturation = 1.06;
      // hero glows: artemis trajectory + rocket heads
      if (t >= 11.0 && t <= 15.1) {
        const v = clamp((t - 11.0) / 4.1, 0, 1);
        const th = lerp(2.95, 0.62, 1 - Math.pow(1 - v, 1.3));
        glowsOut.push({ pos: [0.55 + 1.32 * Math.cos(th), 3.28 + 1.32 * Math.sin(th) * 0.5, 0.05], size: 0.45, color: [0.72, 0.86, 1.0], alpha: 0.6, rays: 1 });
      }
      if (t >= 18.9 && t <= 21.6) {
        const v = clamp((t - 18.9) / 2.7, 0, 1);
        const th = lerp(-0.75, -2.25, v);
        glowsOut.push({ pos: [0.55 + 1.32 * Math.cos(th), 3.28 + 1.32 * Math.sin(th) * 0.5, 0.05], size: 0.5, color: [0.78, 0.9, 1.0], alpha: 0.66, rays: 1 });
      }
    } else if (t < 58) {
      // ACT 2 — WORLD CUP 48
      const bt = (t - 35) % 0.5;
      const pulse = Math.exp(-bt / 0.13);
      cam.y += 0.03 * Math.sin((t - 35) * Math.PI) + 0.028 * pulse;
      cam.dist *= 0.985;
      stars.intensity = 0.92; stars.twinkle = 0.85;
      stars.parallax = [this.swayX * 0.014, Math.sin((t - 35) * 0.6) * 0.006];
      let A = SHAPE_INDEX.dust, B = SHAPE_INDEX.ring48, mix = 0, swirl = 0.1, spread = 0.02, breath = 0.04, bright = 0.9 * smoothstep(35.1, 36.4, t);
      if (t < 38.4) { mix = smoothstep(35.0, 38.0, t); swirl = (1 - mix) * 1.6 + 0.1 * Math.sin(uu0(t) * 0.5); }
      else if (t < 47.4) { A = SHAPE_INDEX.ring48; B = SHAPE_INDEX.text48; mix = smoothstep(38.9, 42.4, t); swirl = (1 - mix) * 0.9; breath = 0.02 + 0.02 * (1 - mix); bright *= 0.95 + 0.1 * smoothstep(42.4, 43.4, t); }
      else if (t < 52.0) { A = SHAPE_INDEX.text48; B = SHAPE_INDEX.ring48; mix = smoothstep(47.5, 51.0, t); swirl = (1 - mix) * 0.9; breath = 0.02 + 0.02 * mix; }
      else { A = SHAPE_INDEX.ring48; B = SHAPE_INDEX.dust; mix = smoothstep(53.5, 56.3, t); swirl = mix * 1.0; bright *= 1 - smoothstep(53.6, 56.3, t); }
      formations.push(mkForm({
        layerA: A, layerB: B, mix, mixSpread: 0.45, breath, spread, sizeScale: 0.96, bright: bright * 0.82,
        colA: [0.52, 1.0, 0.72], colB: [1.0, 0.82, 0.44], twinkle: 0.4, glintFrac: 0.06, swirl,
      }));
      trail.tau = 0.72; trail.soft = 0.32;
      post.bloomStrength = 0.92; post.reflect = 0.64; post.saturation = 1.1; post.exposure = 1.0;
    } else if (t < 82) {
      // ACT 3 — TOTAL SOLAR ECLIPSE
      const uu = t - 58;
      cam.y -= 0.05 * smoothstep(0, 5, uu);
      cam.dist *= 0.99 - 0.035 * smoothstep(0, 9, uu) * (1 - smoothstep(70, 81, t));
      stars.intensity = (0.55 + 0.42 * smoothstep(58, 63.5, t)) * (1 - 0.25 * smoothstep(75, 81.5, t));
      stars.twinkle = 0.6; stars.tint = [0.86, 0.9, 1.0]; stars.tint2 = [1, 0.9, 0.78];
      stars.parallax = [this.swayX * 0.012, 0];
      const env = smoothstep(58.0, 61.8, t) * (1 - smoothstep(75.3, 78.3, t));
      if (t >= 57.9 && env > 0.002) {
        const R = lerp(0.46, 0.94, smoothstep(58.0, 61.8, t)) * (1 - 0.35 * smoothstep(75.3, 78.3, t));
        const spike = 0.35 + 0.65 * Math.exp(-Math.pow((t - 63.0) / 1.15, 2)) + 0.5 * Math.exp(-Math.pow((t - 73.9) / 0.85, 2)) + 0.6 * Math.exp(-Math.pow((t - 66.0) / 0.85, 2)) + 0.55 * Math.exp(-Math.pow((t - 71.55) / 0.95, 2));
        bodies.eclipse = {
          world: [0, 3.72], radius: R,
          corona: smoothstep(59.4, 63.2, t) * (1 - smoothstep(75.5, 78.3, t)) * (1 + 0.10 * Math.sin(uu * 0.9)),
          diamond: clamp(spike, 0, 1.2) * smoothstep(60.0, 62.5, t),
          tintShift: 0.32 + 0.28 * Math.sin(uu * 0.21),
        };
      }
      const mixR = smoothstep(58.4, 62.8, t);
      formations.push(mkForm({
        layerA: SHAPE_INDEX.dust, layerB: SHAPE_INDEX.eclipseRim, mix: mixR, mixSpread: 0.45, breath: 0.014,
        spread: 0, sizeScale: 0.8, bright: 0.07 * smoothstep(58.4, 60.4, t) * (1 - smoothstep(74.6, 78.2, t)),
        colA: [1, 0.9, 0.74], colB: [1, 0.86, 0.62], twinkle: 0.4, glintFrac: 0.06, swirl: 0.07 * Math.sin(uu * 0.4),
      }));
      trail.tau = 0.96; trail.soft = 0.36;
      post.bloomStrength = 0.95; post.reflect = 0.66; post.exposure = 0.98; post.fogColor = [0.55, 0.5, 0.42];
    } else if (t < 104) {
      // ACT 4 — VOYAGER 1
      const uu = t - 82;
      cam.y += 0.10 * smoothstep(0, 8, uu);
      cam.dist *= 1 + 0.045 * smoothstep(0, 7, uu);
      cam.x += 0.03 * Math.sin(uu * 0.22);
      stars.intensity = 1.0 * (1 - 0.25 * smoothstep(100.5, 103.5, t));
      stars.warp = smoothstep(82.0, 86.0, t) * (0.85 - 0.35 * smoothstep(96, 104, t)) + 0.04 * Math.sin(t * 0.7);
      stars.warpCenter = [0.5, 0.6];
      stars.twinkle = 0.6; stars.tint = [0.68, 0.86, 1.0]; stars.tint2 = [1, 0.92, 0.8];
      stars.parallax = [this.swayX * 0.02, 0];
      const beamI = smoothstep(82.6, 84.0, t) * (1 - smoothstep(101.4, 103.6, t)) * 0.95;
      const prog = easeInOutSine(clamp((t - 83.0) / 5.8, 0, 1));
      const head = lerp(0.02, 0.965, prog);
      if (beamI > 0.002) {
        const uvx = this.projectUv(cam, -0.55, 3.0)[0];
        bodies.beam = { x: uvx, halfWidth: 0.0062, head, tail: 0.02, intensity: beamI * 0.8, tint: [0.62, 0.88, 1.0] };
        const tan = this.tanHalfFov(cam.fov); const halfH = tan * cam.dist;
        const wy = cam.y + (head - 0.5) * 2 * halfH;
        glowsOut.push({ pos: [-0.55, wy, 0], size: 0.55, color: [0.66, 0.9, 1.0], alpha: 0.4 * beamI * smoothstep(82.6, 84.0, t), rays: 1 });
      }
      formations.push(mkForm({
        layerA: SHAPE_INDEX.dust, layerB: SHAPE_INDEX.beamLine, mix: smoothstep(82.6, 86.2, t), mixSpread: 0.4, breath: 0.005,
        spread: 0, sizeScale: 0.72, bright: 0.16 * smoothstep(82.6, 84.5, t) * (1 - smoothstep(97.5, 100.8, t)),
        colA: [0.6, 0.86, 1.0], colB: [0.78, 0.9, 1.0], twinkle: 0.5, glintFrac: 0.05, swirl: 0,
      }));
      formations.push(mkForm({
        layerA: SHAPE_INDEX.probe, layerB: SHAPE_INDEX.probe, mix: 0, breath: 0.025, spread: 0.004,
        sizeScale: 0.86, bright: 0.5 * smoothstep(84.6, 86.6, t) * (1 - smoothstep(99.0, 101.4, t)),
        colA: [0.78, 0.88, 1.0], colB: [0.9, 0.94, 1.0], twinkle: 0.3, glintFrac: 0.035, swirl: 0.05 * Math.sin(uu * 0.3),
      }));
      trail.tau = 0.9; trail.soft = 0.4;
      post.bloomStrength = 0.92; post.reflect = 0.7; post.fogColor = [0.35, 0.5, 0.72]; post.saturation = 1.04;
    } else if (t < T.finale) {
      // ACT 5 — AI × MATHEMATICS
      const uu = t - 104;
      const collapse = smoothstep(126.3, 129.15, t);
      cam.y += 0.05 * smoothstep(0, 5, uu);
      cam.dist *= 1 - 0.10 * smoothstep(126.2, 129.5, t);
      stars.intensity = 0.64 * (1 - 0.78 * smoothstep(126.4, 129.5, t));
      stars.twinkle = 0.7; stars.tint = [0.78, 0.9, 1.0]; stars.tint2 = [1, 0.86, 0.68];
      stars.parallax = [this.swayX * 0.012, 0];
      const vMix = smoothstep(104.4, 108.2, t);
      const zMix = smoothstep(110.4, 114.8, t);
      let A = SHAPE_INDEX.dust, B = SHAPE_INDEX.vortex, mix = vMix, swirl = (t - 104) * 0.55 * (1 - zMix);
      if (t >= 110.2) { A = SHAPE_INDEX.vortex; B = SHAPE_INDEX.zeros; mix = zMix; swirl = (t - 104) * 0.55 * (1 - zMix) + 0.04 * Math.sin(uu * 0.5); }
      const formVisible = t < 131.0;
      if (formVisible) {
        const cA = [lerp(0.42, 0.82, zMix), lerp(0.88, 0.95, zMix), lerp(1.0, 1.0, zMix)] as [number, number, number];
        const cB = [lerp(1.0, 1.0, zMix), lerp(0.74, 0.9, zMix), lerp(0.44, 0.76, zMix)] as [number, number, number];
        let bright = 0.82 * smoothstep(104.2, 106.0, t);
        bright *= 1 - 0.86 * smoothstep(129.45, 129.68, t);
        bright *= 1 + 0.25 * collapse * Math.sin(uu * 9.0);
        formations.push(mkForm({
          layerA: A, layerB: B, mix, mixSpread: 0.42, breath: 0.045 * (1 - zMix) + 0.012, spread: 0.012 + 0.07 * collapse,
          sizeScale: 1.07 + 0.14 * vMix, bright, colA: cA, colB: cB, twinkle: 0.5, glintFrac: 0.07,
          swirl: swirl + 0.9 * collapse, collapse: collapse * 0.995, center: SINGULARITY,
        }));
      }
      fluidGain = this.renderer.fluid.enabled ? 1.35 * (1 - smoothstep(126.6, 129.3, t) * 0.85) : 0;
      trail.tau = lerp(0.78, 0.34, collapse); trail.soft = 0.34;
      post.bloomStrength = 0.95; post.reflect = 0.62 * (1 - 0.4 * collapse); post.saturation = 1.1;
      post.exposure = 1.0 * (1 - 0.28 * collapse);
      post.fogColor = [0.38, 0.5, 0.72];
      // singularity core after collapse
      if (t >= 129.2) {
        const beat = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin((t - 129.35) * Math.PI * 2 * 1.55)), 2);
        const grow = smoothstep(129.2, 131.15, t);
        glowsOut.push({ pos: [SINGULARITY[0], SINGULARITY[1], 0], size: 0.16 + 0.34 * grow, color: [1.0, 0.94, 0.84], alpha: (0.45 + 0.55 * beat) * smoothstep(129.2, 129.6, t) * (1 + 0.6 * smoothstep(130.6, 131.2, t)), rays: 1.4 });
      }
    } else {
      // ================= FINALE + FREE MODE =================
      const fcam = this.endCam();
      const freeU = Math.max(0, t - T.free);
      const duckWin = smoothstep(149.55, 150.02, t);
      const freeFade = 1 - smoothstep(T.free - 0.15, T.free + 1.15, t);
      const duckMain = Math.max(duckWin * (1 - smoothstep(152.92, 153.55, t)), 1 - freeFade);
      const duckSub = Math.max(duckWin * (1 - smoothstep(153.2, 153.9, t)), 1 - freeFade);
      const duck = duckSub;
      stars.intensity = 0.42 + 0.52 * smoothstep(131.2, 134.5, t);
      stars.twinkle = 0.65 + 0.1 * smoothstep(T.free, T.free + 3, t);
      stars.tint = [1.0, 0.92, 0.82]; stars.tint2 = [0.82, 0.9, 1.0];
      stars.parallax = [this.swayX * 0.014, freeU * 0.004];
      // main 2027 formation
      const gather = smootherstep(132.8, 137.3, t);
      let mainA: number = SHAPE_INDEX.shock, mainB: number = SHAPE_INDEX.text2027, mainMix = gather;
      let fuseK = 0;
      if (this.fusion) {
        const fu = t - this.fusion.t0;
        if (fu < 0) fuseK = 0;
        else if (fu < 1.9) fuseK = smoothstep(0, 1.5, fu);
        else if (fu < 3.6) fuseK = 1;
        else if (fu < 5.2) fuseK = 1 - smoothstep(3.6, 5.0, fu);
        else { this.fusion = null; fuseK = 0; }
        if (fuseK > 0) { mainA = SHAPE_INDEX.text2027; mainB = SHAPE_INDEX.heart; mainMix = fuseK; }
      }
      const mainBright = smoothstep(131.2, 131.5, t) * (0.92 + 0.08 * Math.sin(t * 1.1)) * (1 - 0.35 * fuseK) * (1 - 0.996 * duckMain);
      if (t >= 131.2) {
        formations.push(mkForm({
          layerA: mainA, layerB: mainB, mix: mainMix, mixSpread: 0.45,
          breath: 0.008 + 0.05 * (1 - gather) * (fuseK > 0 ? 0 : 1), spread: 0.02 + 0.9 * (1 - gather) * (fuseK > 0 ? 0 : 1) + 0.02 * fuseK,
          sizeScale: 1.02 + 0.1 * fuseK, bright: mainBright,
          colA: [1.0, 0.8, 0.54], colB: lerpCol([1.0, 0.89, 0.72], [1.0, 0.72, 0.78], fuseK),
          twinkle: 0.24, glintFrac: 0.045,
          swirl: (1 - gather) * 2.3 * (fuseK > 0 ? 0.15 : 1) + 0.05 * Math.sin(t * 0.4),
        }));
      }
      // name layer
      {
        const ap = smoothstep(138.05, 139.6, t);
        if (t >= 137.8) {
          formations.push(mkForm({
            layerA: SHAPE_INDEX.dust, layerB: this.nameLayer, mix: ap, mixSpread: 0.34,
            breath: 0.006, spread: 0.02 + 0.55 * (1 - ap), sizeScale: 0.98,
            bright: 0.58 * smoothstep(137.9, 138.6, t) * (1 - 0.996 * duckSub), colA: [1.0, 0.83, 0.58], colB: [1.0, 0.86, 0.68],
            twinkle: 0.24, glintFrac: 0.04, swirl: 1.1 * (1 - ap),
          }));
        }
      }
      // blessing layer
      {
        const ap = smoothstep(139.75, 141.05, t);
        if (t >= 139.6) {
          formations.push(mkForm({
            layerA: SHAPE_INDEX.dust, layerB: this.blessingLayer, mix: ap, mixSpread: 0.32,
            breath: 0.005, spread: 0.02 + 0.5 * (1 - ap), sizeScale: 0.86,
            bright: 0.6 * smoothstep(139.8, 140.4, t) * (1 - 0.996 * duckSub), colA: [1.0, 0.86, 0.66], colB: [1.0, 0.92, 0.82],
            twinkle: 0.22, glintFrac: 0.03, swirl: 1.0 * (1 - ap),
          }));
        }
      }
      // ring band
      {
        const ap = smoothstep(137.3, 139.3, t);
        if (t >= 137.2) {
          formations.push(mkForm({
            layerA: SHAPE_INDEX.ringBand, layerB: SHAPE_INDEX.ringBand, mix: 0, breath: 0.012,
            spread: 0.0, sizeScale: 0.8, bright: 0.34 * ap * (0.86 + 0.14 * Math.sin(t * 1.3)) * (1 - 0.996 * duckMain),
            colA: [1.0, 0.8, 0.5], colB: [1.0, 0.64, 0.68], twinkle: 0.85, glintFrac: 0.08,
            swirl: 0.12 * Math.sin(t * 0.5),
          }));
        }
      }
      photo = { alpha: smoothstep(138.8, 140.6, t) * (1 - 0.996 * duckSub), glow: 1.0 };
      skylineVal = smoothstep(136.4, 141.8, t) * (1 - 0.4 * (1 - smoothstep(140.0, 142.0, t)) * 0);
      trail.tau = 1.02; trail.soft = 0.34;
      post.bloomStrength = 0.88; post.reflect = 0.86; post.saturation = 1.09;
      post.fogColor = [0.55, 0.46, 0.36];
      post.exposure = 0.9;
      const preDip = smoothstep(151.96, 152.1, t) * (1 - smoothstep(152.16, 152.28, t));
      post.exposure *= 1 - 0.5 * preDip;
      post.bloomStrength *= 1 - 0.5 * preDip;
      post.ripple = 0.72;
      // rocket head glows etc below
      void fcam;
    }

    // ---- rocket head glows (all acts) ----
    for (const r of this.rockets) {
      if (r.done || r.cu >= 1) continue;
      glowsOut.push({ pos: [r.cx, r.cy, 0], size: 0.3, color: [1.0, 0.88, 0.68], alpha: 0.3, rays: 0.6 });
    }

    // post flash accumulation
    if (this.flashes.length) {
      let fa = 0; let fc: [number, number, number] = [1, 0.92, 0.82];
      for (const fl of this.flashes) {
        const age = t - fl.t0;
        if (age < 0 || age > 1.2) continue;
        const a = fl.amount * Math.exp(-age / 0.11);
        fa += a;
        if (fl.amount > 0.2) fc = fl.color;
      }
      post.flash = Math.min(0.32, fa);
      post.flashColor = fc;
    }

    post.bloomStrength *= 0.38;
    f.stars = stars;
    f.post = post;
    f.bodies = bodies;
    f.formations = formations;
    f.fluidGain = fluidGain;
    f.sparkOpts = sparkOpts;
    f.trail = trail;
    f.glows = glowsOut;
    f.photo = photo;
    f.skyline = skylineVal;
    return f;
  }
}

function uu0(t: number) { return t - 35; }
function dxOrZero(p: PressState | null): number { return p ? 0 : 0; }
function dyOrZero(p: PressState | null): number { return p ? 0 : 0; }
function lerpCol(a: [number, number, number], b: [number, number, number], k: number): [number, number, number] {
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}
