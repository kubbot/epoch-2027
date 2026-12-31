import { harbourScore, PORTS, nearestPort } from './harbour';
import {
  Renderer, defaultPost, defaultFrame,
  type FrameState, type FormationParams, type StarState, type PostState, type GlowItem, type BodyState,
} from '../engine/renderer';
import { defaultForces, type SparkForces } from '../engine/sparks';
import type { RibbonHandle, RibbonStyle } from '../engine/ribbons';
import { ACTS, T, actIndexAt, LEGACY_ACT1_START, MONTH_SPAN, TOTAL_DURATION, globalToLegacy } from './timeline';
import {
  YEAR_DUR, YEAR_INTRO, WEEK_DUR, YEAR_OUTRO_START, YEAR_WEEKS, YEAR_WEEKS_COUNT, YEAR_WEEK_START, YEAR_CATS,
} from './year2026';
import { weekAngle, weekPortraits } from './weekPortraits';
import { farewellHeart, scoreSalute } from './weekSparks';
import { fireBurst, fireFan, type FXEnv, type ShellDef, type SfxName } from './fireworks';
import { SHAPE_INDEX, SHAPE_COUNT, textToWorld, SINGULARITY, VORTEX_CENTER, ECLIPSE, MOON, ARTEMIS_EARTH, artemisPath, VOYAGER_X, PROBE, ZERO_HEIGHTS, buildShapeLayers } from './shapes';
import type { AudioEngine } from '../audio/engine';
import {
  hexToLinear, clamp, lerp, smoothstep, smootherstep, easeOutCubic, easeInOutSine, easeOutQuint, mulberry32, hashString,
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
  shed: number; seed: number; ribbon: RibbonHandle | null; done: boolean; cx: number; cy: number; cu: number;
}
interface LiveGlow { pos: [number, number, number]; color: [number, number, number]; size: number; alpha0: number; rays: number; t0: number; life: number; }
interface LiveFlash { t0: number; amount: number; color: [number, number, number]; }
interface PressState { x0: number; y0: number; t0: number; lx: number; ly: number; moved: number; charging: boolean; charge: number; fluidAcc: number; sparkAcc: number; }

const SERIF_CN = '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif';
const DIAL_CX = 0, DIAL_CY = 3.62, DIAL_RX = 1.51, DIAL_RY = 1.36;
// A dominant colour, hot tips and a second colour for the answering shells.
const MONTH_COLORS = [
  ['#488CFF', '#B8F4FF', '#FF9D42'], ['#FFAE27', '#FFF0B0', '#EF5252'],
  ['#6155FB', '#89F7FF', '#E675F9'], ['#F94224', '#FFCF6C', '#FF8C3B'],
  ['#277FE0', '#B1EDFF', '#46F4DA'], ['#19C795', '#FFE58B', '#FF8932'],
  ['#F02D46', '#FFD465', '#55B7FF'], ['#FF730D', '#FFD38A', '#C66024'],
  ['#3059FF', '#52F5FF', '#B78DFF'], ['#C786FF', '#FFE6B0', '#85BDFF'],
  ['#2885DF', '#B2F8FF', '#F2A453'], ['#FF951D', '#FFE990', '#F75839'],
];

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
  private longBlessing = false;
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
  private random = mulberry32(2027);
  private ignition = [-100, -100, -100];
  private lightEvents: { x: number; y: number; color: number[]; power: number; time: number }[] = [];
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
  get voiceLevel() { return this.audio.voiceLevel; }
  globalTime(): number { return this.phase === 'year' ? this.time : (this.started ? YEAR_DUR + (this.time - LEGACY_ACT1_START) : 0); }
  get totalDuration(): number { return TOTAL_DURATION; }
  private dialNode(i: number): [number, number] {
    const ang = weekAngle(i);
    return [DIAL_CX + Math.sin(ang) * DIAL_RX, DIAL_CY + Math.cos(ang) * DIAL_RY];
  }

  // Use the extra width on a tablet or landscape display for satellite
  // bursts, leaving the same empty aperture around the central number.
  private wing() { return Math.min(5.44, this.baseCam().dist * this.tanHalfFov() * this.aspect * .79); }
  // In landscape the upper sky is also the month label's baseline.
  private upperSkyX() { return -.86 * Math.max(0, this.wing() - 1.65); }

  private yearSalutes(push: (at: number, fn: () => void) => void) {
    const cy = DIAL_CY;
    const gold = ['#FFE3A4', '#FF982F', '#F56619'];
    const pair = (at: number, gap: number, fn: (side: number, time: number) => void) => {
      for (const side of [-1, 1]) {
        const time = at + (side < 0 ? 0 : gap);
        push(time, () => fn(side, time));
      }
    };
    // A hollow crown is already in the sky on the very first frame.
    // The short red shell opens inside the champagne streamers, above '2026'.
    push(0, () => this.burst({ kind: 'chrysanthemum', colors: gold, count: 1020, streamers: 60,
      hollow: 1.31, flat: .42, lowerScale: .29, scale: 1.32, drag: 1.55, gravity: .74, life: 2.74, size: .014,
      stretch: .32, glitter: .17, sfx: 'bigboom', soundSize: 1.46, flashStrength: .08, seed: 12026 }, [0, cy, 0]));
    push(.28, () => this.burst({ kind: 'peony', colors: ['#F4362C', '#FF7C30'], count: 330,
      scale: .89, gravity: .49, life: 1.66, size: .012, flashStrength: .28, sfx: 'none',
      soundSize: .6, seed: 12027 }, [0, cy + 1.43, -.3]));
    pair(.64, .16, side => this.burst({ kind: 'chrysanthemum', colors: COL.iceGold, count: 298,
      streamers: 24, scale: .89, size: .012, gravity: .67, life: 2.13, stretch: .24,
      flashStrength: .23, sfx: 'distant', soundSize: .63, seed: 12030 + side }, [side * this.wing(), cy + .88, -.35]));
    pair(1.54, .12, side => fireFan(this.env, [side * this.wing(), cy - 1.32, 0], {
      colors: gold, arms: 18, axis: .065 * side, spread: .89, speed: 5.86,
      life: 2.45, gravity: 2.42, drag: 1.29, seed: 12040 + side,
    }));
    push(1.54, () => this.playSfx('crackle', { size: .87 }));

    MONTH_COLORS.forEach((colors, i) => {
      const at = YEAR_INTRO + i * MONTH_SPAN;
      const half = at + MONTH_SPAN / 2;
      const [base, tip, accent] = colors;
      const seed = 31000 + i * 31;
      const ring = i === 2 || i === 7 || i === 9;
      const canopy = i === 1 || i === 3 || i === 6 || i === 11;
      // February's six medals are six smaller blossoms below. March, May,
      // June, October and November count their subjects in individual rays.
      const branches = [54, 42, 92, 46, 32, 48, 52, 68, 50, 61, 24, 53][i];
      const aperture = i === 3 ? 1.45 : i === 0 || i === 7 || i === 8 ? 1.22 : 1.16;
      const lean = i % 2 ? 1 : -1;
      // The next month lifts before the cut. Never add the duration of
      // the flight to the downbeat, even when entering via a seek.
      push(at - .74, () => this.launchRocket(at - .74, .74, -lean * this.wing(), cy - 1.47,
        -lean * 1.22, cy, { alpha: .77, width: .016, life: .62, seed }, tip));
      push(at, () => this.burst({
        kind: 'chrysanthemum', colors: [base, tip], streamers: branches, count: branches * (canopy ? 17 : 12),
        hollow: aperture, flat: .35, lowerScale: i === 3 ? .19 : .31, scale: ring ? .86 : canopy ? 1.32 : 1.06, life: canopy ? 2.45 : 2.08,
        size: .014, stretch: .3, drag: 1.84, turbulence: .16, gravity: ring ? .28 : .63,
        flashStrength: .08, sfx: 'bigboom', soundSize: canopy ? 1.37 : 1.12, seed,
      }, [0, cy, 0]));
      push(at + .18, () => this.burst({
        kind: 'ring', colors: [accent, tip], count: ring ? 295 : 168, scale: ring ? .92 : i === 3 ? .38 : .55,
        ringTilt: ring ? .44 : .25, ringRoll: lean * .38, hollow: aperture - .07, size: .01, gravity: .3,
        life: 1.74, drag: 1.83, stretch: .13, flashStrength: 0, sfx: 'none', soundSize: .4, seed: seed + 1,
      }, [0, cy, 0]));
      // A couplet high on either wing. The answer comes from the opposite
      // side first on alternate months, then the middle voice takes over.
      if (i === 1) {
        for (let j = 0; j < 3; j++) {
          pair(at + .61 + .43 * j, .11, side => this.burst({
            kind: 'peony', colors: side < 0 ? COL.ice : gold, count: 132, scale: .51, size: .011,
            life: 1.48, gravity: .56, sfx: side < 0 ? 'none' : 'pop', soundSize: .46,
            flashStrength: .09, seed: seed + 13 + j * 3 + side,
          }, [side * this.wing() * (1 - .27 * j), cy + .52 + .59 * j, -.2]));
        }
      } else pair(at + .73, ring ? .32 : .18, side => this.burst({
        kind: canopy ? 'willow' : 'peony', colors: [accent, base], count: canopy ? 200 : 148,
        scale: canopy ? .81 : .62, gravity: canopy ? 1.23 : .76, drag: 1.68, life: canopy ? 2.48 : 1.85,
        stretch: .21, size: .012, sfx: side > 0 ? 'none' : 'distant', soundSize: .56,
        flashStrength: .2, seed: seed + 4 + side,
      }, [side * lean * this.wing() * .84, cy + 1.23 + side * .13, -.21]));
      push(half - .83, () => this.launchRocket(half - .83, .83, lean * this.wing(), cy - 1.36,
        0, cy + 1.52, { alpha: .68, width: .014, life: .58, seed: seed + 6 }, accent));
      push(half, () => this.burst({
        kind: ring ? 'ring' : canopy ? 'chrysanthemum' : 'saturn', colors: [accent, tip],
        count: canopy ? 405 : 314, streamers: canopy ? 31 : undefined, scale: canopy ? 1.19 : .87,
        size: .012, stretch: .23, life: 2.09, gravity: .51, drag: 1.67, ringTilt: i === 7 ? .04 : 1.02,
        ringRoll: -.34 * lean, flashStrength: .32, sfx: 'boom', soundSize: .88, seed: seed + 7,
      }, [0, cy + 1.52, 0]));
      if (canopy) {
        push(half + .23, () => this.burst({ kind: 'peony', colors: [base], count: 150, scale: .48,
          size: .012, gravity: .37, life: 1.32, flashStrength: .15, sfx: 'none', soundSize: .4, seed: seed + 8,
        }, [0, cy + 1.52, 0]));
      }
      // Stepped comets climb from below the type. The longest fans fold
      // back down the edges of the frame instead of raining on the caption.
      pair(half + .72, .17, side => fireFan(this.env, [side * this.wing(), cy - 1.28, 0], {
        colors: canopy ? gold : [tip, base], arms: canopy ? 16 : 10, axis: (i === 3 ? .11 : -.045) * side,
        spread: i === 3 ? .54 : canopy ? .81 : .58, speed: canopy ? 5.8 : 4.5, life: canopy ? 2.6 : 2,
        gravity: 2.18, drag: 1.29, seed: seed + 10 + side,
      }));
    });
  }

  private buildYearCues() {
    const out: Cue[] = [];
    const push = (t: number, fn: () => void) => out.push({ t, fn });
    this.yearSalutes(push);
    YEAR_WEEKS.forEach((w, i) => {
      const t = YEAR_WEEK_START(i);
      const { mood, shell, score } = weekPortraits[i];
      const [x0, y0] = this.dialNode(i);
      const ruler = w.week === 47;
      const tBurst = t + (ruler ? 1 : .18);
      const [x, y] = w.week === 14 ? [.57, DIAL_CY + 1.74]
        : w.week === 15 ? [-.55, DIAL_CY + 1.19]
        : ruler ? [DIAL_RX * .68, DIAL_CY + 1.42] : [0, DIAL_CY + 1.48];
      const warm = mood === 'joy' || mood === 'hope';
      const ink = YEAR_CATS[w.category].colors[0];
      const colors = warm ? ['#FFB454', w.category === 'sport' ? '#FF665A' : ink]
        : ['#68CDFF', ink];
      const eclipse = w.week === 33;
      const lunar = w.week === 14 || w.week === 15;
      if (mood === 'quiet') {
        // A suspended arc of rain for sombre news, with neither percussion
        // nor an initial flash. Staggered drips share a slow downward pull.
        for (let j = 0; j < 3; j++) {
          push(t + .07 + j * .09, () => {
            const rand = mulberry32(6000 + i * 7 + j);
            const earth = w.category === 'earth';
            const fault = w.category === 'world';
            const tint = hexToLinear(earth ? '#6FD3E5' : fault ? '#93ABEF' : '#77B7FA');
            this.renderer.sparks.spawn(Math.round(34 * this.countScale), (_k, s) => {
              const u = (rand() - .5) * 2;
              // A receding wave, a parting seam, or the quiet arc of rain.
              const ridge = earth ? .26 * Math.sin(u * 4.8 + j * .28)
                : fault ? .42 * Math.abs(u) - .17 : .16 - .53 * u * u;
              s.x = u * 1.04; s.y = DIAL_CY + 1.69 + ridge + rand() * .19;
              s.z = rand() * .5 - .25; s.vx = fault ? Math.sign(u) * .32 : -.045 - .04 * rand();
              s.vy = -.24 - .88 * rand(); s.vz = 0;
              s.life = .87 + rand() * .48; s.cool = .74; s.size = .008 + .006 * rand(); s.seed = rand();
              [s.r, s.g, s.b] = tint;
              s.turb = .06; s.drag = .58; s.grav = .48; s.buoy = 0; s.stretch = .22;
            });
          });
        }
        return;
      }
      // Small weekly glints belong to the dial. Reserve the middle of the
      // frame for the much slower monthly cut, including on narrow phones.
      push(t, () => this.singlePoint(x0, y0, ink, .019, .61));
      if (score || w.week === 53) {
        push(tBurst, () => {
          if (score) scoreSalute(this.renderer.sparks, w.week, y, this.countScale);
          else farewellHeart(this.renderer.sparks, y, this.countScale);
          this.playSfx('shimmer', { size: .56 });
        });
        return;
      }
      if (lunar) {
        const reverse = w.week === 15;
        push(t + .09, () => this.yearArc(74, this.upperSkyX(), DIAL_CY + 1.48, .85,
          reverse ? 1.18 : -.9, reverse ? 4.36 : 2.05, '#93CEFF', .0075, 1.19));
      }
      if (ruler) {
        for (let tick = 0; tick <= 24; tick++) {
          push(t + .06 + tick * .94 / 24, () => this.singlePoint(x * (tick / 12 - 1),
            y, tick % 6 ? '#65C4FF' : '#FFE4BD', tick % 6 ? .008 : .017, 1.18 - tick * .03));
        }
      }
      if (!w.major && !lunar && !ruler && !eclipse) return;
      const kind = lunar ? 'star' : (ruler ? 'palm' : shell);
      // Crossettes subdivide into 22 sparks each. Size by branch count,
      // not by total particles, to avoid burying the next beat in embers.
      const count = kind === 'crossette' ? 14 : kind === 'palm' ? 42 :
        lunar ? 96 : eclipse ? 158 : 179;
      const def: ShellDef = {
        kind, colors: eclipse ? ['#FFB94F', '#FFF3C9'] : colors, count,
        scale: lunar ? .41 : ruler ? .28 : eclipse ? .48 : w.scale * .66,
        size: lunar || ruler ? .009 : .012, life: lunar ? 1.08 : ruler ? .69 : w.week === 46 ? 1 : 1.52, drag: 2.5,
        gravity: eclipse ? .14 : .46, turbulence: .16, stretch: .095,
        ringTilt: eclipse ? 0 : kind === 'saturn' ? 1.25 : .53, ringRoll: (i % 2 ? .39 : -.31),
        hollow: eclipse ? .37 : 0, glitter: .11, flashStrength: eclipse ? .02 : .11,
        splitDelay: .34,
        sfx: lunar || ruler ? 'shimmer' : 'none',
        soundSize: .5, seed: 26000 + i * 97,
      };
      push(tBurst, () => this.burst(def, [x + (ruler ? 0 : this.upperSkyX()), y, 0]));
    });
    // All 53 trails meet two seconds into the coda. One shell takes the
    // place of every marker before the whole scene fades to moonlight.
    push(YEAR_OUTRO_START + 2, () => this.burst({
      kind: 'chrysanthemum', colors: ['#FF9B45', '#FFE6B6'], count: 848, streamers: 53,
      scale: 1.84, life: 2.58, drag: 1.72, hollow: .18, gravity: .78,
      glitter: .18, size: .013, stretch: .29, flashStrength: .24,
      sfx: 'bigboom', soundSize: 1.22, seed: 88001,
    }, [0, DIAL_CY, 0]));
    this.yearCues = out.sort((a, b) => a.t - b.t);
  }

  private stepYear(dtReal: number) {
    this.time += dtReal;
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
    // Keep the fireworks centred at 43% of the frame on every screen.
    // One world unit projects to min(100vw / 4.1, 100vh / 7.4) / .985.
    const cam = this.baseCam();
    cam.dist *= .985;
    cam.y = DIAL_CY - .14 * cam.dist * this.tanHalfFov(cam.fov);
    f.cam = cam;
    const stars: StarState = { ...f.stars, intensity: .52, twinkle: .58, tint: [.44, .74, 1], tint2: [1, .8, .64], parallax: [this.swayX * .014, t * .00049] };
    const post = defaultPost();
    post.bloomStrength = .45; post.reflect = .84; post.exposure = .95; post.saturation = 1.21;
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
    post.flash = Math.min(.045, fa); post.flashColor = fc;
    for (const r of this.rockets) { if (!r.done && r.cu < 1) glowsOut.push({ pos: [r.cx, r.cy, 0], size: 0.28, color: [1.0, 0.9, 0.72], alpha: 0.28, rays: 0.6 }); }
    const intro = t < YEAR_INTRO;
    const coda = t - YEAR_OUTRO_START;
    const p = intro ? clamp((t - .2) / 2.68, 0, 1) * YEAR_WEEKS_COUNT
      : clamp((t - YEAR_INTRO) / WEEK_DUR, 0, YEAR_WEEKS_COUNT);
    const week = Math.floor(p) + 1;
    const age = t - YEAR_WEEK_START(week - 1);
    const fade = smoothstep(.08, .52, t) * (1 - smoothstep(1.84, 2.51, coda));
    const ruler = !intro && week === 47;
    f.dial = {
      progress: p, alpha: fade, center: [DIAL_CX, DIAL_CY], rxWorld: DIAL_RX, ryWorld: DIAL_RY,
      colors: this.dialColors, pulse: intro || coda > 0 ? .93 : .58,
      gather: clamp(coda / 2, 0, 1), lightDay: -1,
    };
    if (!intro && (week === 14 || week === 15)) {
      // The launch crosses a bright limb, then slips behind the far side.
      const k = clamp((age + (week === 14 ? 0 : WEEK_DUR)) / (2 * WEEK_DUR), 0, 1);
      f.bodies.moon = { world: [this.upperSkyX(), DIAL_CY + 1.48], radius: .54 + .09 * k,
        light: [-.74, .48, -.47 + k * .72], earthshine: .85,
        intensity: smoothstep(0, .08, k) * (1 - smoothstep(.86, 1, k)) };
    }
    if (!intro && week === 33) {
      f.bodies.eclipse = { world: [this.upperSkyX(), DIAL_CY + 1.48], radius: .46,
        corona: .63 * smoothstep(.03, .28, age), diamond: 1 - smoothstep(.24, .86, age), tintShift: .28 };
    }
    f.stars = stars; f.post = post;
    f.trail = { tau: ruler ? .24 : .43, soft: .11, drift: [0, 0] };
    f.sparkOpts = { sizeScale: 1.06, stretchScale: 1.19, gain: 1.19 };
    f.glows = glowsOut;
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
    const name = Array.from((this.gift.name ?? '').trim()).slice(0, 12).join('');
    const bl = Array.from((this.gift.blessing ?? '').trim()).slice(0, 40);
    if (this.layerData) {
      // Restore defaults when previewing a different gift in the same tab.
      this.renderer.formation.updateLayer(this.nameLayer, name ? textToWorld(name,
        { family: SERIF_CN, weight: 600, cx: 0, cy: 3.04, maxW: 3.25, maxH: 0.48, depth: 0.04 },
        SHAPE_COUNT, hashString(name)) : this.layerData[this.nameLayer]);
      let blessing = this.layerData[this.blessingLayer];
      if (bl.length) {
        const lines = Math.ceil(bl.length / 15);
        const length = Math.ceil(bl.length / lines);
        const seed = hashString(bl.join(''));
        const parts = Array.from({ length: lines }, (_, i) =>
          textToWorld(bl.slice(i * length, (i + 1) * length).join(''),
            { family: SERIF_CN, weight: 500, cx: 0, cy: 2.51 - i * 0.30,
              maxW: 3.25, maxH: lines === 1 ? 0.27 : 0.214, depth: 0.02 },
            Math.ceil(SHAPE_COUNT / lines), seed + i));
        // Interleave so low-quality devices sampling a prefix retain every line.
        blessing = new Float32Array(SHAPE_COUNT * 4);
        for (let i = 0; i < SHAPE_COUNT; i++) {
          const j = Math.floor(i / lines) * 4;
          blessing.set(parts[i % lines].subarray(j, j + 4), i * 4);
        }
      }
      this.renderer.formation.updateLayer(this.blessingLayer, blessing);
    }
    const photos = this.gift.photos ?? [];
    await this.renderer.photoRing.setPhotos(photos);
    this.longBlessing = bl.length > 30;
  }

  setHooks(h: DirectorHooks) { this.hooks = h; }

  // ================= camera helpers =================
  private tanHalfFov(fov = 50) { return Math.tan((fov * Math.PI) / 360); }
  baseCam(): Cam {
    const halfH = Math.max(3.7, 2.05 / this.aspect);
    return { x: 0, y: 2.35, dist: halfH / this.tanHalfFov(), fov: 50 };
  }
  endCam(): Cam {
    const halfH = Math.max(4.35, 2.46 / this.aspect);
    return { x: 0, y: halfH * 0.666, dist: halfH / this.tanHalfFov(), fov: 50 };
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
      // Ease back to the same lens at each hand-off. buildFrame and the
      // simulation must project with the same camera, even during a push-in.
      const c = this.baseCam();
      // At 9:16, reserve the top safe area for the progress bar and controls.
      const short = 1 - smoothstep(3.7, 4.45, c.dist * this.tanHalfFov(c.fov));
      const window = (a: number, b: number, d: number, e: number) =>
        smootherstep(a, b, t) * (1 - smootherstep(d, e, t));
      if (t < 35) {
        const drift = window(10, 16, 21, 35);
        c.y += 0.18 * drift;
        c.dist *= 1 - 0.048 * drift;
        c.x -= 0.24 * drift;
      } else if (t < 58) {
        const lift = window(35, 39, 53, 58);
        c.dist *= 1 - 0.037 * lift;
        c.x += 0.26 * Math.sin((t - 35) * 0.42) * lift;
        c.y += 0.016 * Math.sin((t - 35) * Math.PI * 4) * lift;
        c.y += 0.36 * short * window(40, 44.5, 47.7, 51.4);
      } else if (t < 82) {
        const zoom = window(58, 68, 72, 82);
        c.y += 0.09 * zoom;
        c.dist *= 1 - 0.074 * zoom;
      } else if (t < 104) {
        const drift = window(82, 90, 99, 104);
        c.y += 0.05 * drift;
        c.dist *= 1 + 0.037 * drift;
        c.x += 0.24 * Math.sin((t - 82) * 0.22) * drift;
      } else {
        c.y += 0.05 * window(104, 109, 126, 130);
        c.y += (0.10 + 0.52 * short) * window(109.3, 114.7, 119.4, 123.5);
        c.dist *= 1 - 0.082 * window(126.2, 129.1, 129.1, 130);
      }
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
    const rise = smootherstep(145.55, 148.66, t) * (1 - smootherstep(150.5, 151.2, t));
    const pull = smootherstep(151.1, 153.12, t) * (1 - smootherstep(153.12, 155.9, t));
    c.dist *= 1 + 0.025 * rise + 0.056 * pull;
    c.y += 0.16 * rise + 0.18 * pull;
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

  private playSfx(name: string, opts: { size?: number; pan?: number; duration?: number; pitch?: number } = {}) {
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
    const seed = def.seed ?? ((this.random() * 0xffffffff) >>> 0);
    fireBurst(this.env, { ...def, seed }, origin);
    if (this.phase === 'main' && this.time >= T.finale) {
      const power = Math.min(1.8, (def.scale ?? 1) ** 1.35);
      this.lightEvents.push({ x: origin[0], y: origin[1], time: this.time, power,
        color: hexToLinear(def.colors[0] ?? '#ffca80') });
      if (this.lightEvents.length > 18) this.lightEvents.shift();
    }
    const sz = def.soundSize ?? (0.5 + 0.5 * (def.scale ?? 1));
    if (sz > 0.85 && def.kind !== 'crossette') this.haptic(sz > 1.4 ? [16, 26, 30] : 12);
  }

  private launchRocket(tLaunch: number, dur: number, x0: number, y0: number, x1: number, y1: number, style?: Partial<RibbonStyle>, colorHex?: string) {
    if (this.rockets.length > 60) return;
    const tint: [number, number, number] = colorHex ? hexToLinear(colorHex) : [1, 0.86, 0.62];
    const docked = this.phase === 'main' && this.time >= T.finale;
    if (docked) {
      const port = nearestPort(x0);
      [x0, y0] = PORTS[port];
      this.ignition[port] = tLaunch;
      this.glows.push({ pos: [x0, y0, 0], color: [1, 0.52, 0.18], size: 0.43,
        alpha0: 1, rays: 1.4, t0: tLaunch, life: 0.67 });
    }
    const st: RibbonStyle = {
      tint, width: 0.019, alpha: 0.92, heat: 1, life: 0.5, seed: this.random() * 10,
      ...style,
    };
    const ribbon = this.renderer.ribbons.spawn(st, x0, y0, 0);
    this.rockets.push({ t0: tLaunch, dur, x0, y0, x1, y1, shed: 0, seed: this.random() * 6.28, ribbon, done: false, cx: x0, cy: y0, cu: 0 });
    if (!this.fastForward) this.playSfx('whoosh', { size: 0.35 + 0.12 * y1, pan: clamp(x0 / 2.4, -0.8, 0.8), duration: dur });
  }

  /** Rocket + apex burst helper. Returns absolute launch info for duo sync. */
  private rocketBurst(tApex: number, x: number, y: number, def: ShellDef, o: { dur?: number; x0?: number; style?: Partial<RibbonStyle>; actStart?: number; rocketX?: number; rocketY?: number } = {}) {
    const actStart = o.actStart ?? ACTS[actIndexAt(Math.max(0, tApex - 0.01))].start;
    let dur = o.dur ?? clamp(0.5 + 0.14 * Math.sqrt(Math.max(0.5, y)), 0.62, 1.2);
    let tLaunch = tApex - dur;
    if (tLaunch < actStart + 0.04) { tLaunch = actStart + 0.04; dur = Math.max(0.3, tApex - tLaunch); }
    const x0 = o.x0 ?? clamp(x * 0.72 + (this.random() - 0.5) * 0.25, -1.6, 1.6);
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

  /** Comets light behind the score's existing attacks. These layers have
   * no independent sound, flash or haptics, including on a dropped frame. */
  private stageFans() {
    const gold = ['#FFE8AE', '#FF9439', '#F15B1D'];
    const ice = ['#BBF2FF', '#368CFB', '#56D9FF'];
    const mint = ['#CEFFE9', '#23DD98', '#10AB96'];
    const red = ['#FFE3B0', '#FF4B34', '#E51F44'];
    const bank = (at: number, x: number, y: number, colors: string[], arms: number, axis: number,
      spread: number, speed: number, life: number, gravity: number, drag = 1.26) => {
      const seed = Math.round((at + x) * 1000);
      this.addCue(at, () => fireFan(this.env, [x, y, 0], { colors, arms, axis, spread, speed, life, gravity, drag, seed }));
    };
    const fromDeck = (at: number, p: 0 | 1 | 2, colors: string[], axis: number, speed: number) => {
      bank(at, PORTS[p][0], PORTS[p][1], colors, 13, axis, .97, speed, 2.44, 2.77);
      this.addCue(at, () => {
        this.ignition[p] = at;
        // A wide screen can hold a counter-fan outside each roof. Launch
        // off the same charge so all three diagonals meet at the water.
        const wing = this.wing();
        if (p === 1 || wing < 2.9) return;
        fireFan(this.env, [...PORTS[p], 0], {
          colors: p === 0 ? [...colors, ...gold] : [...gold, ...colors], arms: 17,
          axis: (p - 1) * .87, spread: .69, speed: 3.8 + wing * 1.05,
          life: 2.86, gravity: 2.76, drag: 1.16, seed: Math.round(at * 1000) + p,
        });
      });
    };
    for (const side of [-1, 1]) {
      // A silver horseshoe unfolds on either side of the returning signal.
      bank(28.54, 0, 3.88, ice, 18, side * 1.04, 1.16, 3.8, 3.66, 2.2);
      // 24 jets per stand, rising outside the numbers on the scoreboard.
      bank(45.04, side * 1.49, 1.46, side < 0 ? mint : gold, 24, side * .11, .59, 5.56, 2.55, 2.25);
      bank(52.2 + .17 * side, side * 1.47, 1.53, mint, 13, -side * .41, .93, 5.62, 2.81, 2.43);
      // Two blue spindles surround the vortex, then fall into its sink.
      bank(124.22, 0, 3.35, ice, 14, side * .67, .78, 3.76, 2.49, 1.64);
    }
    bank(55.62, 0, 3.9, gold, 39, 0, 3.14, 3.95, 3.7, 2.95);
    bank(74.6, 0, ECLIPSE.cy, gold, 46, 0, 3.3, 4.39, 3.52, 2.78);
    // The beam still owns the left half as the twenty-fourth hour lands.
    bank(98.81, .68, 3.95, ice, 24, .07, 2.19, 3.12, 3.32, 1.84);
    // Let the first impact climb from the quays. Keep all three decks
    // dark while the dedication is being read and on the last solo lift.
    fromDeck(T.detonate + .16, 0, gold, .19, 5.95);
    fromDeck(T.detonate + .16, 2, gold, -.19, 5.95);
    fromDeck(T.detonate + .47, 1, red, 0, 4.28);
    fromDeck(146.97, 0, ice, .42, 5.16);
    fromDeck(147.12, 1, gold, 0, 4.73);
    fromDeck(147.31, 2, ice, -.42, 5.16);
    bank(149.25, -.18, 5.98, gold, 42, 0, 3.58, 3.63, 2.17, 3.26);
    fromDeck(152.34, 1, gold, 0, 6.67);
    fromDeck(152.53, 0, red, .35, 5.64);
    fromDeck(152.62, 2, red, -.35, 5.64);
  }

  private buildCues() {
    this.stageFans();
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
    // Keep the spacecraft moving along the same curve as its particle map.
    this.addCue(11.0, () => {
      this.artRibbonA = this.renderer.ribbons.spawn({ tint: [1, 0.64, 0.26], width: 0.018, alpha: 1, heat: 1, life: 1.45, seed: 3.3 }, ...artemisPath(false, 0), 0);
    });
    this.addCue(15.1, () => { this.artRibbonA?.stop(); });
    this.addCue(18.9, () => {
      this.artRibbonB = this.renderer.ribbons.spawn({ tint: [1, 0.82, 0.54], width: 0.019, alpha: 1, heat: 1, life: 1.3, seed: 4.1 }, ...artemisPath(true, 0), 0);
    });
    this.addCue(21.6, () => { this.artRibbonB?.stop(); });
    this.B(18.95, { kind: 'chrysanthemum', colors: ['#3689FA', '#C4F2FF'], count: 634, streamers: 41, scale: 1.35, hollow: .17, life: 2.6, gravity: 0.52, drag: 1.18, sfx: 'bigboom', soundSize: 1.45 }, -0.65, 4.08);
    this.sm(18.95, 19.48, 0.3);
    this.crackleAt(19.25, -0.65, 4.08, 0.82);
    this.B(21.6, { kind: 'ring', colors: [...COL.ice], count: 160, scale: 0.61, hollow: 0.23, life: 1.7, gravity: 0.08, sfx: 'shimmer', soundSize: 0.7 }, ...ARTEMIS_EARTH);
    this.RB(22.2, 0.45, 3.55, { kind: 'willow', colors: [...COL.silver], count: 320, scale: 0.9, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 1.0 });
    this.RB(23.8, -0.65, 3.85, { kind: 'chrysanthemum', colors: [...COL.pearl], count: 520, scale: 0.95, life: 2.9, drag: 1.62, sfx: 'boom', soundSize: 1.05 });
    this.pistil(23.8, -0.65, 3.85, [...COL.ice], 0.42);
    this.RB(25.4, 0.7, 3.45, { kind: 'ring', colors: [...COL.ice], count: 290, scale: 0.95, life: 2.4, drag: 1.55, ringTilt: 0.3, sfx: 'boom', soundSize: 0.95 });
    this.addCue(25.4, () => this.burst({ kind: 'peony', colors: [...COL.pearl], count: 140, scale: 0.42, life: 1.8, drag: 1.9, sfx: 'none' }, [0.7, 3.45, 0]));
    this.RB(26.9, -0.5, 4.0, { kind: 'crossette', colors: ['#BFE4FF', '#FFF4E2'], count: 26, scale: 0.9, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(28.5, 0.0, 3.88, { kind: 'chrysanthemum', colors: ['#F5B348', '#CBF1FF'], count: 594, streamers: 33, hollow: .29, scale: 1.56, life: 2.8, drag: 1.45, glitter: 0.16, sfx: 'bigboom', soundSize: 1.5 });
    this.addCue(28.5, () => this.burst({ kind: 'willow', colors: [...COL.gold], count: 300, scale: 0.85, life: 3.6, gravity: 1.1, drag: 1.95, sfx: 'none' }, [0.0, 3.88, 0]));
    this.pistil(28.5, 0.0, 3.88, [...COL.ice], 0.4);
    this.sm(28.5, 28.98, 0.3);
    this.crackleAt(28.8, 0, 3.88, 1.1);
    this.RB(30.3, -1.0, 3.25, { kind: 'peony', colors: [...COL.pearl], count: 280, scale: 0.66, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(31.1, 1.0, 3.6, { kind: 'peony', colors: [...COL.gold], count: 280, scale: 0.7, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(31.9, 0.0, 4.0, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 520, scale: 0.96, life: 2.8, drag: 1.6, sfx: 'boom', soundSize: 1.05 });
    this.pistil(31.9, 0.0, 4.0, [...COL.ice], 0.42);
    this.RB(33.2, -0.5, 3.4, { kind: 'willow', colors: [...COL.gold], count: 320, scale: 0.82, life: 3.5, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.9 });
    this.RB(33.9, 0.55, 3.5, { kind: 'peony', colors: [...COL.champagne], count: 300, scale: 0.68, life: 2.2, drag: 1.65, sfx: 'boom', soundSize: 0.8 });

    // ================= ACT 2 WORLD CUP 35–58 =================
    // A stadium wave crests first on the left, then on the right. The
    // centre stays open while 48 resolves. The big downbeat crowns the arena.
    const stands = ['#37D9AE', '#88F5CD'], cup = ['#FFAB4C', '#FFE1A0'];
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const tier = Math.floor(i / 2);
      this.RB(36 + i * 0.5, side * (1.47 - 0.08 * tier), 3.04 + 0.54 * tier,
        { kind: 'peony', colors: i % 2 ? cup : stands, count: 140, scale: 0.45, life: 1.45, soundSize: 0.62 },
        { x0: 1.36 * side, dur: 0.62 });
    }
    this.RB(39.5, 0, 3.70, { kind: 'ring', colors: cup, count: 200, scale: 1.29, life: 1.95, ringTilt: 0.48, soundSize: 0.93 });
    this.B(40.25, { kind: 'crossette', colors: stands, count: 14, scale: 1.1, life: 1.52, soundSize: 0.82 }, 0, 3.7);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      this.RB(42.5 + i * 0.5, 1.65 * side, 2.44 + i * 0.55,
        { kind: 'palm', colors: i < 2 ? stands : cup, count: 36, scale: 0.57, life: 1.68, size: 0.008, soundSize: 0.64 },
        { x0: 1.82 * side, dur: 0.48 });
    }
    this.RB(45, 0, 3.5, { kind: 'ring', colors: cup, count: 240, scale: 0.89, gravity: 0.15, life: 2.48, ringTilt: 0.77, hollow: 1.21, flashStrength: 0.04, sfx: 'bigboom', soundSize: 1.47 }, { x0: 0, rocketY: 2.36 });
    this.sm(45, 45.46, 0.3);
    this.crackleAt(45.3, 0, 4.84, 0.72);
    for (let i = 0; i < 5; i++) {
      const x = -1.64 + 0.82 * i;
      this.RB(46 + i * 0.25, x, 1.9 + 0.24 * Math.abs(x),
        { kind: 'palm', colors: i % 2 ? stands : cup, count: 34, scale: 0.51, life: 1.48, gravity: 0.74, soundSize: 0.58 },
        { x0: x * 0.72, dur: 0.44 });
    }
    this.RB(47.75, 0, 3.45, { kind: 'palm', colors: cup, count: 84, scale: 1.1, life: 2.9, soundSize: 1.1 });
    this.RB(48.5, -0.98, 3.7, { kind: 'butterfly', colors: stands, count: 250, scale: 0.78, life: 2.4, soundSize: 0.85 });
    this.RB(48.75, 0.98, 3.7, { kind: 'butterfly', colors: cup, count: 250, scale: 0.78, life: 2.4, soundSize: 0.85 });
    this.RB(49.5, 0, 3.75, { kind: 'doubleHelix', colors: [stands[0], cup[1]], count: 340, scale: 0.98, life: 2.5, soundSize: 1.05 });
    // confetti motes (slow fall)
    const confetti = (): ShellDef => ({ kind: 'peony', colors: [stands[0], cup[1], '#FF655F'], count: 280, scale: 1.0, life: 4.3, gravity: 0.22, drag: 2.6, turbulence: 1.5, stretch: 0.012, size: 0.013, glitter: 0.04, sfx: 'fizz', soundSize: 0.6 });
    this.B(50.3, confetti(), 0, 4.45);
    this.B(51.0, confetti(), -0.72, 4.3);
    this.B(51.6, confetti(), 0.72, 4.36);
    this.RB(51.2, -1.1, 3.3, { kind: 'peony', colors: [...COL.gold], count: 250, scale: 0.58, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(51.7, 1.1, 3.5, { kind: 'peony', colors: [...COL.emerald], count: 250, scale: 0.58, life: 2.1, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(52.2, 0, 3.95, { kind: 'chrysanthemum', colors: [...COL.goldW], count: 500, scale: 0.92, life: 2.8, drag: 1.62, sfx: 'boom', soundSize: 1.05 });
    this.RB(53.3, 0, 3.8, { kind: 'ring', colors: [...COL.gold], count: 280, scale: 1.05, life: 2.4, drag: 1.5, ringTilt: 0.26, sfx: 'boom', soundSize: 1.0 });
    this.RB(53.9, -1.1, 3.25, { kind: 'peony', colors: [...COL.coral], count: 250, scale: 0.58, life: 2.0, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(54.2, 1.1, 3.45, { kind: 'peony', colors: stands, count: 250, scale: 0.58, life: 2.0, drag: 1.65, sfx: 'boom', soundSize: 0.8 });
    this.RB(54.5, -0.1, 4.25, { kind: 'peony', colors: [...COL.emerald], count: 280, scale: 0.62, life: 2.1, drag: 1.62, sfx: 'boom', soundSize: 0.85 });
    this.RB(55.6, 0, 3.9, { kind: 'willow', colors: [...COL.gold], count: 360, scale: 1.12, life: 3.7, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 1.15 });
    this.addCue(55.6, () => this.burst({ kind: 'peony', colors: stands, count: 300, scale: 0.62, life: 2.2, drag: 1.65, sfx: 'none' }, [0, 3.9, 0]));
    this.RB(56.9, 0.6, 3.5, { kind: 'peony', colors: [...COL.gold], count: 280, scale: 0.56, life: 2.2, drag: 1.65, sfx: 'boom', soundSize: 0.8 });

    // ================= ACT 3 ECLIPSE 58–82 =================
    // Ejecta leave the limb in offset fans, not a second concentric shell.
    const flare = (t: number, axis: number, count: number, energy: number) => {
      this.addCue(t, () => {
        const rand = mulberry32(Math.round(t * 1000));
        const rays = Array.from({ length: 18 }, () => axis + (rand() + rand() - 1) * 0.49);
        this.renderer.sparks.spawn(Math.floor(count * this.countScale), (i, s) => {
          const a = rays[i % rays.length] + (rand() - 0.5) * 0.038;
          const v = energy * (0.33 + 2.03 * rand()), r = ECLIPSE.R + 0.045 * rand();
          s.x = Math.cos(a) * r; s.y = ECLIPSE.cy + Math.sin(a) * r; s.z = 0;
          s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; s.vz = (rand() - 0.5) * v * 0.7;
          s.life = 0.89 + rand() * 1.74; s.cool = 0.76 + 0.34 * rand();
          s.size = 0.0045 + 0.006 * rand(); s.seed = rand();
          s.r = 0.71; s.g = 0.20 + rand() * 0.29; s.b = 0.034 + rand() * 0.12;
          s.turb = 0.095; s.drag = 0.73 + rand() * 0.49; s.grav = 0.09 + rand() * 0.12;
          s.buoy = 0; s.stretch = 0.055 + rand() * 0.098;
        });
      });
    };
    for (const [t, axis] of [[66, 0.47], [71.55, 3.64]]) {
      this.addCue(t, () => {
        this.playSfx('bigboom', { size: 1.48, pan: 0.3 * Math.cos(axis) });
        this.haptic([16, 24, 28]);
      });
      flare(t, axis, 276, 1.57);
      flare(t + 0.14, axis + Math.PI, 184, 1.24);
      flare(t + 0.36, 2.14, 112, 1.12);
      flare(t + 0.57, -1.45, 94, 1.19);
      this.addCue(t + 0.05, () => this.playSfx('shimmer', { size: 1.1 }));
    }
    this.sm(66, 66.95, 0.22);
    this.sm(71.55, 72, 0.26);
    flare(67.7, 0.62, 122, 1.21);
    flare(68.8, 3.78, 85, 1.1);
    this.addCue(68.8, () => this.playSfx('distant', { size: 0.78, pan: -0.4 }));
    flare(73.9, 3.52, 96, 1.07);
    this.B(74.6, { kind: 'willow', colors: ['#FFBE68', '#FFE1AF'], count: 320, scale: 1.15, life: 3.2, gravity: 0.87, drag: 1.69, sfx: 'boom', soundSize: 1.1, hollow: 0.82, flashStrength: 0.12 }, 0, ECLIPSE.cy);
    this.RB(76.4, -0.6, 3.9, { kind: 'crossette', colors: ['#FFF1D6', '#FFFFFF'], count: 26, scale: 0.85, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(77.3, 0.65, 3.85, { kind: 'crossette', colors: ['#FFF1D6', '#FFE2B0'], count: 26, scale: 0.85, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(78.6, 0.0, 3.7, { kind: 'peony', colors: ['#FFF4E2', '#FFE9C6'], count: 380, scale: 0.9, life: 2.4, drag: 1.58, glitter: 0.12, sfx: 'boom', soundSize: 1.0 });
    this.RB(79.9, 0.0, 3.55, { kind: 'willow', colors: ['#FFD9A0', '#FFC98A'], count: 320, scale: 0.85, life: 3.5, gravity: 1.1, drag: 1.95, sfx: 'boom', soundSize: 0.95 });
    this.RB(81.0, -0.85, 3.3, { kind: 'peony', colors: ['#FFE9C6', '#FFFFFF'], count: 250, scale: 0.55, life: 2.1, drag: 1.7, sfx: 'boom', soundSize: 0.8 });
    this.RB(81.35, 0.85, 3.45, { kind: 'peony', colors: ['#FFE9C6', '#FFFFFF'], count: 250, scale: 0.55, life: 2.1, drag: 1.7, sfx: 'boom', soundSize: 0.8 });

    // ================= ACT 4 VOYAGER 82–104 =================
    // Mark the signal itself. Firing a separate rocket here used to hide
    // the receiver and break the relationship between the scale and the beam.
    this.B(88.5, { kind: 'ring', colors: ['#6BDDFF', '#E9F7FF'], count: 150, scale: 0.48, life: 2.35, drag: 1.15, gravity: 0.06, sfx: 'distant', soundSize: 0.77 }, VOYAGER_X, 5.1);
    this.B(92.7, { kind: 'chrysanthemum', colors: ['#67CDFB', '#FFCD8E'], count: 150, streamers: 16, scale: 0.67, size: 0.008, gravity: 0.28, life: 2.65, sfx: 'distant', soundSize: 1.05 }, VOYAGER_X, 5.1);
    // Six four-hour intervals, rising on the major ticks of the scale.
    for (let i = 1; i <= 6; i++) {
      const at = 96 + (i - 1) * 0.35;
      this.B(at, { kind: 'peony', colors: ['#FFC276', '#9FE9FF'], count: 52, scale: 0.20, life: 1.45, gravity: 0.11, drag: 2.2, turbulence: 0.1, stretch: 0.03, size: 0.008, sfx: 'none', flashStrength: 0.15 }, VOYAGER_X, 0.54 + i * 0.76);
      this.addCue(at, () => this.playSfx('pop', { size: 0.3, pitch: 0.8 + (i - 1) * 0.07, pan: -0.38 }));
    }
    this.RB(98.8, 0.68, 3.95, { kind: 'willow', colors: ['#A8E4FF', '#FFE9C6'], count: 380, scale: 1.1, life: 3.9, gravity: 1.05, drag: 1.9, sfx: 'distant', soundSize: 1.15 }, { dur: 1.05, style: { tint: [0.62, 0.86, 1], width: 0.024 } });
    this.addCue(98.8, () => this.burst({ kind: 'peony', colors: ['#D8F4FF', '#FFFFFF'], count: 280, scale: 0.72, life: 2.4, drag: 1.55, turbulence: 0.3, sfx: 'none', flashStrength: 0.4 }, [0.68, 3.95, 0]));
    this.RB(100.7, 0.35, 3.4, { kind: 'peony', colors: ['#FFE9C6', '#FFF4E2'], count: 250, scale: 0.56, life: 2.1, drag: 1.65, sfx: 'distant', soundSize: 0.8 }, { style: { width: 0.014, alpha: 0.8 } });
    this.RB(101.5, 1.2, 3.6, { kind: 'peony', colors: ['#BFE9FF', '#E8F7FF'], count: 250, scale: 0.56, life: 2.1, drag: 1.65, sfx: 'distant', soundSize: 0.8 }, { style: { width: 0.014, alpha: 0.8 } });
    this.RB(102.7, 1.05, 4.3, { kind: 'peony', colors: ['#BFE9FF', '#E8F7FF'], count: 140, scale: 0.32, life: 2.6, drag: 1.6, sfx: 'distant', soundSize: 0.5 }, { dur: 0.8, style: { width: 0.012, alpha: 0.6 } });

    // ================= ACT 5 AI × MATH 104–130 =================
    this.addCue(129.15, () => { if (!this.fastForward) this.audio.duck(0.04, 0.35); });
    this.addCue(T.detonate - 0.04, () => { if (!this.fastForward) this.audio.duck(1.0, 0.15); });
    this.B(108.2, { kind: 'spiral', colors: ['#45B8F5', '#70F5FC'], count: 250, scale: 1.08, life: 2.3, drag: 1.5, ringTilt: 0.48, sfx: 'bigboom', soundSize: 1.19 }, 0, 3.35);
    this.sm(108.2, 108.62, 0.3);
    // Six impulses pull the spiral open. The central channel then stays clear
    // until the fourteenth node lands and the lattice can be read in full.
    for (let i = 0; i < 6; i++) {
      const t = 111 + i * 0.25, x = i % 2 ? 1.32 : -1.32;
      this.B(t, { kind: 'star', colors: ['#5AC6FF', '#ABF7FF'], count: 65, scale: 0.33, life: 1.24, gravity: 0.15, drag: 2.3, turbulence: 0.12, size: 0.008, sfx: 'none' }, x, 2.05 + i * 0.53);
      this.addCue(t, () => this.playSfx('pop', { size: 0.4, pitch: 1.2 + i * 0.12, pan: x > 0 ? 0.4 : -0.4 }));
    }
    for (let i = 0; i < 5; i++) {
      const side = i % 2 ? 1 : -1;
      this.B(118.1 + i * 0.22, { kind: 'crossette', colors: ['#4496F7', '#7EE9FF'], count: 12, scale: 0.51, size: 0.007, life: 1.6, gravity: 0.41, soundSize: 0.57 }, side * 1.58, 2.12 + 0.58 * i);
    }
    this.RB(120, 0, 3.4, { kind: 'chrysanthemum', streamers: 39, colors: ['#57BDFF', '#CAF9FF'], count: 560, scale: 1.66, life: 2.8, drag: 1.35, sfx: 'boom', soundSize: 1.15 });
    this.RB(121.8, -0.7, 3.6, { kind: 'crossette', colors: ['#6FE6FF', '#FFD9A0'], count: 28, scale: 0.9, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(122.6, 0.7, 3.6, { kind: 'crossette', colors: ['#8E9BFF', '#BFEFFF'], count: 28, scale: 0.9, life: 2.0, drag: 1.5, sfx: 'boom', soundSize: 0.95 });
    this.RB(124.2, 0, 3.35, { kind: 'spiral', colors: [...COL.cyber], count: 520, scale: 1.28, life: 2.8, drag: 1.45, ringTilt: 0.45, sfx: 'bigboom', soundSize: 1.45 });
    this.addCue(124.2, () => this.burst({ kind: 'ring', colors: ['#39D2FF', '#8176FC'], count: 300, scale: 1.46, hollow: .78, life: 2.5, drag: 1.5, ringTilt: 0.16, sfx: 'none' }, [0, 3.35, 0]));
    this.RB(125.4, 0, 3.45, { kind: 'peony', colors: ['#FFFFFF', '#FFD9A0'], count: 420, scale: 0.95, life: 2.4, drag: 1.55, glitter: 0.16, sfx: 'boom', soundSize: 1.05 });

    // ================= FINALE 130+ =================
    this.addCue(T.detonate, () => {
      const O: [number, number, number] = [SINGULARITY[0], SINGULARITY[1], SINGULARITY[2]];
      this.burst({ kind: 'chrysanthemum', colors: ['#FF7926', '#FFE99F'], count: 874, streamers: 46, scale: 2.17, hollow: .42, life: 2.8, drag: 1.35, turbulence: 0.34, stretch: 0.29, glitter: 0.18, sfx: 'bigboom', soundSize: 2.4 }, O);
      this.burst({ kind: 'willow', colors: ['#FF442E', '#FD8734'], count: 320, scale: 1.3, life: 4.2, gravity: 1.08, drag: 1.85, sfx: 'none' }, O);
      this.burst({ kind: 'ring', colors: ['#FFCD67', '#FF9A36'], count: 270, scale: 1.68, hollow: .96, life: 2.8, drag: 1.42, ringTilt: 0.12, sfx: 'none' }, O);
      this.burst({ kind: 'ring', colors: ['#7AD7FF', '#3890FF'], count: 235, scale: 1.25, hollow: .69, life: 2.4, drag: 2.6, stretch: 0.02, ringTilt: 0.5, ringRoll: 0.4, sfx: 'none' }, O);
      this.flashes.push({ t0: this.time, amount: .048, color: [1, .72, .44] });
      this.haptic([30, 40, 60]);
    });
    this.sm(T.detonate, T.detonate + 0.95, 0.2);
    this.crackleAt(131.55, 0, 3.45, 1.5);
    // Scale the highest shells with portrait height. Ports and lower shells
    // remain attached to the buildings when the viewport changes.
    for (const { at, dur, port, x, y, shell } of harbourScore()) {
      const altitude = () => y + smoothstep(3.7, 5.3, y) *
        clamp(0.52 * (this.endCam().dist * this.tanHalfFov() - 4.9), -0.35, 0.6);
      const hero = !!shell.streamers;
      let target: number | undefined;
      this.addCue(at - dur, () => {
        target = altitude();
        this.launchRocket(at - dur, dur, PORTS[port][0], PORTS[port][1], x, target,
          { width: hero ? 0.029 : 0.018, life: dur + (hero ? 0.9 : 0.36),
            alpha: hero ? 0.82 : 0.56 }, shell.colors[0]);
      });
      this.addCue(at, () => {
        const y1 = target ?? altitude();
        target = undefined;
        this.burst(shell, [x, y1, 0]);
        if (hero) {
          // A long gold canopy opens from the actual, viewport-adjusted
          // apex. Its loud report belongs only to the 53-ray main shell.
          fireFan(this.env, [x, y1, -.08], { colors: ['#FFF1AC', '#FFB640', '#E16C19'],
            arms: 45, axis: 0, spread: 3.53, speed: 4.41, life: 4.58, gravity: 3.31, drag: 1.32, seed: 15225 });
          this.schedule(0.22, () => this.burst({ kind: 'peony', scale: 0.71, count: 156,
            colors: ['#ff5246', '#ffa059'], drag: 2.28, stretch: 0.12, life: 1.15,
            sfx: 'none', flashStrength: 0.05 }, [x, y1, 0]));
        }
      });
    }
    this.crackleAt(149.64, -0.18, 6.08, 0.84);
    this.crackleAt(150.47, 0.7, 4.2, 0.9);
    this.crackleAt(152.69, 0, 5.3, 1.36);
    this.crackleAt(153.24, 0.35, 3.7, 0.84);
    this.sm(152.78, 153.22, 0.36);
  }

  /** A single brief light point with a tiny halo (marching ruler in W47). */
  private singlePoint(x: number, y: number, hex: string, size: number, life: number) {
    const c = hexToLinear(hex);
    this.renderer.sparks.spawn(1, (_i, s) => {
      s.x = x; s.y = y; s.z = 0; s.vx = 0; s.vy = 0.05; s.vz = 0;
      s.life = life; s.cool = 1; s.size = size; s.seed = this.random();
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
      s.x = cx + Math.cos(a) * radius + (this.random() - 0.5) * 0.008;
      s.y = cy + Math.sin(a) * radius * 0.92 + (this.random() - 0.5) * 0.008;
      s.z = 0;
      s.vx = 0; s.vy = 0.045 + this.random() * 0.03; s.vz = 0;
      s.life = life * (0.85 + this.random() * 0.25); s.cool = 1; s.size = size; s.seed = this.random();
      s.r = c[0]; s.g = c[1]; s.b = c[2]; s.turb = 0.03; s.drag = 0.5; s.grav = 0.04; s.buoy = 0; s.stretch = 0;
    });
  }

  // ================= lifecycle =================
  private resetTransient() {
    this.renderer.resetTrails();
    this.renderer.sparks.clear();
    this.renderer.fluid.clear();
    this.renderer.fluid.enabled = false;
    this.renderer.ribbons.clear();
    this.rockets = [];
    this.ignition.fill(-100);
    this.lightEvents = [];
    this.random = mulberry32(2027);
    this.aiQuietUntil = 0;
    this.heroSparkAcc = 0;
    this.scheduled = [];
    this.glows = [];
    this.flashes = [];
    this.artRibbonA = null; this.artRibbonB = null;
    this.press = null;
    this.dragFluid = false;
    this.fluidAcc = 0; this.fluidFreeAcc = 0; this.fluidSplatCount = 0;
    this.fusion = null;
    this.lastUserFire = -100; this.lastAmbient = -100;
    this.freeCounter = 0;
    this.slowmos = this.slowmos.filter(s => s.t0 < T.free);
  }

  /** Start the experience at a global timeline second (0 = 2026 chapter, YEAR_DUR+120 = direct to finale). */
  async startShow(globalStart = 0) {
    this.resetTransient();
    const g = Math.max(0, globalStart);
    this.started = true;
    this.playing = true;
    this.paused = false;
    this.showStartOffset = g;
    // Do not attach transport changes to an autoplay promise: it may settle
    // after a replay, a seek, or even a transition to another chapter.
    void this.audio.unlock();
    if (g < YEAR_DUR) {
      this.phase = 'year';
      this.time = g;
      this.env.now = g;
      let lo = 0, hi = this.yearCues.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (this.yearCues[m].t < g - 1e-4) lo = m + 1; else hi = m; }
      this.yearCueCursor = lo;
      if (!this.audio.ctx || this.audio.ctx.state === 'running') this.audio.startYearScore(g);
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
    if (!this.audio.ctx || this.audio.ctx.state === 'running') this.audio.startScore(legacyStart);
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
    this.audio.stopAll();
    this.showStartOffset = 0;
    const target = clamp(globalTarget, 0, TOTAL_DURATION + 30);
    this.resetTransient();
    this.lastDtReal = 1 / 30;
    this.swayX = this.swayTarget = 0;
    this.started = true;
    this.playing = false;
    this.fastForward = true;
    let guard = 0;
    if (target < YEAR_DUR) {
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
        if (target - this.time < 0.57) this.renderer.render(this.buildFrame(), true);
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
      this.time += 1 / 30;
      if (this.time > legacyTarget) this.time = legacyTarget;
      this.env.now = this.time;
      this.processCuesAndSchedules();
      this.stepRockets();
      this.stepFluid(1 / 30);
      this.stepHeroRibbons(1 / 30);
      if (this.time >= T.free) {
        if (this.lastAmbient < 0) this.lastAmbient = T.free - 0.66;
        this.updateFreeInput(1 / 30);
      }
      this.renderer.update((1 / 30) * this.timeScale(this.time), this.time, this.computeForces(this.time), 1 / 30);
      if (legacyTarget - this.time < 0.72) this.renderer.render(this.buildFrame(), true);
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
    this.lastDtReal = Math.min(dtReal, 0.067);
    this.swayX += (this.swayTarget - this.swayX) * Math.min(1, dtReal * 3.0);
    if (!this.started || !this.playing || this.paused) return;
    // Audio is scheduled in absolute seconds. Slow motion affects particles
    // only: the score, shutters, captions and apex cues share one clock.
    let score = this.audio.scoreTime(this.phase);
    // A blocked or interrupted AudioContext may join an already moving
    // visual clock. Schedule only the remaining music at the current frame.
    if (this.audio.ctx?.state === 'running' && (score === null || this.time - score > 0.21)) {
      if (this.phase === 'year') this.audio.startYearScore(this.time, 0);
      else {
        this.audio.startScore(this.time, 0);
        if (this.time >= T.free) this.audio.startFreeMusic();
      }
      score = this.audio.scoreTime(this.phase);
    }
    dtReal = score === null ? dtReal : Math.max(0, score - this.time);
    if (dtReal === 0) return;
    if (this.phase === 'year') { this.stepYear(dtReal); return; }
    const ts = this.timeScale(this.time);
    const dtShow = Math.min(dtReal, 0.067) * ts;
    const prevTime = this.time;
    this.time += dtReal;
    this.env.now = this.time;
    if (this.time >= T.free && prevTime < T.free) this.enterFreeMode();
    this.processCuesAndSchedules();
    this.updateFreeInput(dtReal);
    this.stepRockets();
    this.stepFluid(dtShow);
    this.stepHeroRibbons(dtShow);
    this.renderer.update(dtShow, this.time, this.computeForces(this.time), dtReal);
  }

  private enterFreeMode() {
    this.audio.startFreeMusic();
    this.audio.duck(1.0, 0.8);
    if (!this.renderer.fluid.enabled) {
      this.renderer.fluid.clear();
      this.renderer.fluid.enabled = true;
    }
    this.lastAmbient = this.time - 0.66;
  }

  private stepRockets() {
    for (const r of this.rockets) {
      if (r.done) continue;
      const u = clamp((this.time - r.t0) / r.dur, 0, 1);
      const docked = this.phase === 'main' && this.time >= T.finale;
      const k = 1 - Math.pow(1 - u, docked ? 1.38 : 1.7);
      const y = r.y0 + (r.y1 - r.y0) * k;
      const x = r.x0 + (r.x1 - r.x0) * (docked ? u : 1 - Math.pow(1 - u, 1.35))
        + Math.sin(Math.PI * u) * Math.sin(u * 7 + r.seed) * 0.028;
      // Secondary grains follow the travelled segment, independent of fps.
      if (docked) {
        const count = Math.floor(u * r.dur * 115 * this.countScale) - r.shed;
        if (count > 0) {
          r.shed += count;
          this.renderer.sparks.spawn(count, (i, s) => {
            const v = (i + this.random()) / count;
            s.x = lerp(r.cx, x, v); s.y = lerp(r.cy, y, v); s.z = 0;
            s.seed = this.random();
            s.vx = (this.random() - 0.5) * 0.27; s.vy = 0.18 * s.seed; s.vz = 0;
            s.life = 0.51 + 1.22 * this.random(); s.cool = 0.87;
            s.size = 0.007 + 0.009 * s.seed; s.stretch = 0.13;
            s.r = 1; s.g = 0.46 + s.seed * 0.32; s.b = 0.12;
            s.drag = 1.2; s.grav = 0.56; s.turb = 0.22; s.buoy = 0;
          });
        }
      }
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
        s.x = x + (this.random() - 0.5) * 0.02; s.y = y + (this.random() - 0.5) * 0.02; s.z = 0;
        s.vx = (this.random() - 0.5) * 0.12; s.vy = -0.08 - this.random() * 0.12; s.vz = 0;
        s.life = 0.7 + this.random() * 0.5; s.cool = 1; s.size = 0.0075; s.seed = this.random();
        s.r = tint[0]; s.g = tint[1]; s.b = tint[2];
        s.turb = 0.5; s.drag = 1.4; s.grav = 0.15; s.buoy = 0; s.stretch = 0.025;
      });
    };
    const t = this.time;
    const outbound = t >= 11 && t <= 15.1;
    const returning = t >= 18.9 && t <= 21.6;
    if (outbound || returning) {
      const [x, y] = artemisPath(returning, returning ? (t - 18.9) / 2.7 : (t - 11) / 4.1);
      (returning ? this.artRibbonB : this.artRibbonA)?.push(x, y, 0);
      if (this.heroSparkAcc > 0.045) emitSpark(x, y, [1, 0.62, 0.29]);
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
          const open = smoothstep(109.2, 113.7, t) * (1 - smoothstep(119.6, 123.0, t));
          const rad = 0.08 + 0.04 * Math.sin(t * 0.6 + k * 0.7);
          const px = c[0] + Math.cos(a) * rad + (k % 2 ? 1 : -1) * open * 0.27;
          const py = c[1] + Math.sin(a) * (rad * 0.5 + open * 0.15);
          const tint = k % 4 === 0 ? [0.08, 0.08, 0.78] : [0.017, 0.29, 0.93];
          const b = 0.065 * env;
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

  // ambient fireworks in free mode are handled via updateFreeInput/time checks
  private ambientFire() {
    const palettes = [COL.iceGold, COL.champagne, COL.azure, COL.violet];
    const kinds: ShellDef['kind'][] = ['peony', 'chrysanthemum', 'willow', 'ring', 'spiral', 'saturn', 'crossette', 'doubleHelix'];
    const col = palettes[Math.floor(this.random() * palettes.length)];
    const kind = this.time < T.free + 1.68 ? 'willow' : kinds[Math.floor(this.random() * kinds.length)];
    const side = this.random() < 0.5 ? -1 : 1;
    const low = this.time > T.free + 2 && this.random() < 0.3;
    const x = side * (low ? 1.3 + this.random() * 0.25 : 1.22 + this.random() * 0.4);
    const y = low ? 3.0 + this.random() * 0.5 : 4.66 + this.random() * 0.85;
    const def: ShellDef = { kind, colors: [...col], count: kind === 'crossette' ? 26 : 320, scale: low ? 0.44 : (kind === 'willow' ? 0.62 : 0.54 + this.random() * 0.24), life: kind === 'willow' ? 3.2 : 2.4, drag: kind === 'willow' ? 1.95 : undefined, gravity: kind === 'willow' ? 1.1 : undefined, sfx: kind === 'ring' ? 'pop' : 'boom', soundSize: 0.8 };
    if (this.time < T.free + 1.68) {
      def.colors = ['#ffb14d', '#88ceff']; def.scale = 0.99;
      def.stretch = 0.23; def.size = 0.013; def.count = 214;
    }
    const dur = 0.79;
    this.launchRocket(this.time, dur, x * 0.75, 0.05, x, y, { life: 1.38 }, col[0]);
    this.schedule(dur, () => this.burst(def, [x, y, 0]));
  }

  private computeForces(t: number): SparkForces {
    const f = defaultForces();
    if (t >= T.finale) {
      f.wind = [0.13 + 0.055 * Math.cos(t), 0.015, 0.02];
      f.curl = 0.76;
    }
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
    if (this.freeActive() && !this.press && t > this.aiQuietUntil && t - this.lastUserFire > 1.5 && t - this.lastAmbient > 1.75) {
      this.lastAmbient = t;
      this.ambientFire();
    }
    // charge logic
    const p = this.press;
    if (p && this.freeActive()) {
      const held = (performance.now() - p.t0) / 1000;
      if (held > 0.3) {
        p.charging = true;
        const previous = p.charge;
        p.charge = clamp((held - 0.3) / 0.95, 0, 1);
        const step = [1, 0.85, 0.5, 0.15].findIndex(v => previous < v && p.charge >= v);
        if (step >= 0) {
          this.playSfx('charge', { pitch: [2, 1.5, 1.25, 1][step], pan: p.lx / this.cssW - 0.5 });
          if (step === 0) this.haptic(10);
        }
        this.hooks.onCharge?.(p.charge, true);
        // sparkle feedback at pointer
        const [wx, wy] = this.screenToWorld(p.lx, p.ly, cam);
        p.sparkAcc += dtReal;
        if (p.sparkAcc > 0.035) {
          p.sparkAcc = 0;
          const col = this.lastPalette;
          this.renderer.sparks.spawn(1, (_i, s) => {
            const a = this.random() * 6.283;
            s.x = wx + Math.cos(a) * 0.06; s.y = Math.max(0.3, wy + Math.sin(a) * 0.06); s.z = 0;
            s.vx = -Math.sin(a) * 0.5; s.vy = Math.cos(a) * 0.5 + 0.2; s.vz = 0;
            s.life = 0.45 + 0.2 * p.charge; s.cool = 1; s.size = 0.008 + 0.006 * p.charge; s.seed = this.random();
            [s.r, s.g, s.b] = col; s.turb = 0.4; s.drag = 1.8; s.grav = 0.1; s.buoy = 0; s.stretch = 0.03;
          });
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
        const hasGift = !!(this.gift.name || this.gift.blessing || this.renderer.photoRing.count);
        const halfH = cam.dist * this.tanHalfFov(cam.fov);
        const radius = Math.min(1.57, halfH * (hasGift ? .27 : .398));
        post.bloomStrength = .46;
        f.dial = { progress: (realT * 4) % YEAR_WEEKS_COUNT, alpha: 1,
          center: [0, cam.y + (hasGift ? -.08 : .068) * halfH], rxWorld: radius, ryWorld: radius * .96,
          colors: this.dialColors, pulse: .88, cover: true };
      }
      void s;
    } else if (t < 35) {
      // ACT 1 — ARTEMIS II. Silver regolith, cobalt earthshine, amber radio trace.
      const bo = smoothstep(15.2, 15.55, t) * (1 - smoothstep(18.7, 18.98, t));
      const appear = smoothstep(10, 11, t);
      const fade = 1 - smoothstep(19.4, 25.4, t);
      stars.intensity = (0.48 + 0.13 * smoothstep(20, 29, t)) * (1 - 0.96 * bo);
      stars.twinkle = 0.48;
      stars.parallax = [this.swayX * 0.012, (t - 10) * 0.0007];
      stars.tint = [0.5, 0.7, 1.0]; stars.tint2 = [1, 0.88, 0.72];
      if (appear * fade > 0.001) {
        bodies.moon = {
          world: [MOON.cx, lerp(2.72, MOON.cy, easeOutCubic(clamp((t - 10) / 2.4, 0, 1)))], radius: 1.25,
          light: [-0.87, 0.45, 0.23 - 0.12 * smoothstep(11, 19, t)],
          intensity: appear * fade * (1 - 0.96 * bo) * 0.93, earthshine: 0.90,
        };
      }
      const earth = smoothstep(10.2, 11.2, t) * (1 - smoothstep(21.8, 24.4, t));
      if (earth > 0.001) {
        bodies.earth = { world: ARTEMIS_EARTH, radius: 0.224, light: [-0.86, 0.34, 0.37], intensity: earth * (1 - 0.93 * bo) * 0.82 };
      }
      formations.push(mkForm({
        layerA: SHAPE_INDEX.orbit, layerB: SHAPE_INDEX.orbit, breath: 0.002,
        sizeScale: 0.74, bright: 0.56 * smoothstep(11, 13.2, t) * (1 - smoothstep(21.6, 23.1, t)) * (1 - bo),
        colA: [0.27, 0.58, 1.0], colB: [1.0, 0.66, 0.32], twinkle: 0.18, glintFrac: 0.01,
      }));
      trail.tau = 0.67; trail.soft = 0.31;
      post.bloomStrength = 0.81; post.reflect = 0.47 * (1 - bo); post.exposure = 1 - 0.39 * bo;
      post.saturation = 1.06; post.horizonGlow = 0.64 * (1 - bo);
      const returning = t >= 18.9 && t <= 21.6;
      if ((t >= 11 && t <= 15.1) || returning) {
        const [x, y] = artemisPath(returning, returning ? (t - 18.9) / 2.7 : (t - 11) / 4.1);
        glowsOut.push({ pos: [x, y, 0], size: 0.27, color: [1, 0.73, 0.39], alpha: 1.8, rays: 1.9 });
      }
    } else if (t < 58) {
      // ACT 2 — WORLD CUP 48. Gold lettering inside the emerald stands.
      const pulse = Math.exp(-((t - 35) % 0.5) / 0.13);
      stars.intensity = 0.44; stars.twinkle = 0.67;
      stars.parallax = [this.swayX * 0.014, Math.sin((t - 35) * 0.6) * 0.006];
      stars.tint = [0.29, 0.85, 0.65]; stars.tint2 = [1, 0.67, 0.28];
      const focus = smoothstep(39.1, 42.5, t) * (1 - smoothstep(47.2, 49.7, t));
      const fade = 1 - smoothstep(50.2, 54.1, t);
      const arena = smoothstep(35.1, 37.4, t) * fade;
      formations.push(mkForm({
        layerA: SHAPE_INDEX.dust, layerB: SHAPE_INDEX.ring48, mix: arena, mixSpread: 0.4,
        breath: 0.006, spread: 0.007, sizeScale: 0.96, bright: arena * (0.63 + 0.20 * pulse) * (1 - 0.21 * focus),
        colA: [0.035, 0.95, 0.57], colB: [1, 0.78, 0.37], twinkle: 0.32, glintFrac: 0.024, swirl: 0.09 * Math.sin((t - 35) * 0.62),
      }));
      if (focus > 0.001) {
        formations.push(mkForm({
          layerA: SHAPE_INDEX.ring48, layerB: SHAPE_INDEX.text48, mix: focus, mixSpread: 0.39,
          breath: 0.009, spread: 0.01, sizeScale: 1.17, bright: 1.16 * smoothstep(0, 0.8, focus),
          colA: [1, 0.41, 0.07], colB: [1, 0.85, 0.45], twinkle: 0.24, glintFrac: 0.05, swirl: (1 - focus) * 0.44,
        }));
      }
      trail.tau = 0.55; trail.soft = 0.29;
      post.bloomStrength = 0.79; post.reflect = 0.65; post.saturation = 1.09; post.exposure = 0.98;
    } else if (t < 82) {
      // ACT 3 — TOTAL SOLAR ECLIPSE. Quiet contacts bookend the two ejections.
      const totality = smoothstep(58.1, 61.8, t) * (1 - smoothstep(75.1, 78.2, t));
      stars.intensity = 0.46 * (1 - 0.72 * totality);
      stars.twinkle = 0.45; stars.tint = [0.43, 0.64, 1.0]; stars.tint2 = [1, 0.81, 0.58];
      stars.parallax = [this.swayX * 0.012, 0];
      if (totality > 0.001) {
        const peak = (at: number, width: number) => Math.exp(-(((t - at) / width) ** 2));
        const contact = peak(63, 0.84) + peak(73.9, 0.76);
        const flash = peak(66, 0.49) + peak(71.55, 0.44);
        bodies.eclipse = {
          world: [ECLIPSE.cx, ECLIPSE.cy], radius: ECLIPSE.R * (0.73 + 0.27 * totality),
          corona: totality * (0.91 + 0.45 * flash),
          diamond: 0.055 + contact * 1.48 + 0.65 * flash,
          tintShift: 0.11 + 0.45 * contact,
        };
      }
      formations.push(mkForm({
        layerA: SHAPE_INDEX.eclipseRim, layerB: SHAPE_INDEX.eclipseRim, breath: 0.007,
        sizeScale: 0.74, bright: 0.10 * smoothstep(61.7, 64.9, t) * (1 - smoothstep(73.9, 75.1, t)),
        colA: [1, 0.52, 0.16], colB: [1, 0.85, 0.64], twinkle: 0.74, glintFrac: 0.03,
      }));
      trail.tau = 0.61; trail.soft = 0.25;
      post.bloomStrength = 0.76; post.reflect = 0.53; post.exposure = 0.96; post.fogColor = [0.22, 0.33, 0.6];
    } else if (t < 104) {
      // ACT 4 — VOYAGER 1. Blue signal, twenty-four hours and a copper dish.
      const beamI = smoothstep(82.6, 84, t) * (1 - smoothstep(99.5, 102.7, t));
      const craft = smoothstep(84.6, 87.1, t) * (1 - smoothstep(97.7, 99.2, t));
      const source = lerp(2.25, 0.54, smootherstep(89.7, 91.6, t));
      const [beamX, tail] = this.projectUv(cam, VOYAGER_X, source);
      const [, head] = this.projectUv(cam, VOYAGER_X, lerp(source, 5.1, easeInOutSine(clamp((t - 83) / 5.5, 0, 1))));
      stars.intensity = 0.51 * (1 - 0.36 * smoothstep(100.5, 103.5, t));
      stars.warp = smoothstep(82, 86, t) * (1 - smoothstep(98.8, 104, t)) * (0.71 + 0.13 * Math.sin(t * 0.7));
      stars.warpCenter = this.projectUv(cam, PROBE.x, PROBE.y);
      stars.twinkle = 0.49; stars.tint = [0.42, 0.71, 1.0]; stars.tint2 = [1, 0.74, 0.44];
      stars.parallax = [this.swayX * 0.02, 0];
      if (beamI > 0.002) {
        bodies.beam = { x: beamX, halfWidth: 0.0062, head, tail, intensity: beamI, tint: [0.41, 0.84, 1.0] };
        bodies.earth = { world: [VOYAGER_X, source], radius: 0.15, light: [0.67, 0.68, 0.36], intensity: beamI * 0.85 };
      }
      formations.push(mkForm({
        layerA: SHAPE_INDEX.beamLine, layerB: SHAPE_INDEX.beamLine, breath: 0.002,
        sizeScale: 0.68, bright: 0.35 * smoothstep(91.1, 92.45, t) * (1 - smoothstep(98.5, 100.2, t)),
        colA: [0.23, 0.65, 1.0], colB: [1, 0.64, 0.29], twinkle: 0.16, glintFrac: 0.01,
      }));
      formations.push(mkForm({
        layerA: SHAPE_INDEX.dust, layerB: SHAPE_INDEX.probe, mix: smoothstep(84.6, 87.1, t),
        breath: 0.006, spread: 0.004, sizeScale: 0.96, bright: 0.82 * craft,
        colA: [0.34, 0.68, 1.0], colB: [1, 0.67, 0.32], twinkle: 0.3, glintFrac: 0.025, swirl: 0.14 * Math.sin((t - 82) * 0.41),
      }));
      trail.tau = 0.61; trail.soft = 0.32;
      post.bloomStrength = 0.73; post.reflect = 0.54; post.fogColor = [0.22, 0.42, 0.71]; post.saturation = 1.05;
    } else if (t < T.finale) {
      // ACT 5 — AI × MATHEMATICS. The galaxy resolves into a ruled lattice,
      // held clear for 14 pings, then folds back before the final ignition.
      const uu = t - 104;
      const collapse = smoothstep(126.3, 129.15, t);
      stars.intensity = 0.36 * (1 - 0.93 * smoothstep(126.4, 129.5, t));
      stars.twinkle = 0.65; stars.tint = [0.48, 0.71, 1.0]; stars.tint2 = [1, 0.69, 0.37];
      stars.parallax = [this.swayX * 0.012, 0];
      const vMix = smoothstep(104.4, 108.2, t);
      const zMix = smoothstep(110.4, 114.8, t) * (1 - smoothstep(119.2, 122.6, t));
      const resolved = smoothstep(0.65, 1, zMix);
      const bright = smoothstep(104.2, 106, t) * (1 - smoothstep(128.1, 129.42, t));
      formations.push(mkForm({
        layerA: t < 110.2 ? SHAPE_INDEX.dust : SHAPE_INDEX.vortex,
        layerB: t < 110.2 ? SHAPE_INDEX.vortex : SHAPE_INDEX.zeros, mix: t < 110.2 ? vMix : zMix,
        mixSpread: 0.36, breath: lerp(0.025, 0.003, zMix), spread: 0.008 + 0.07 * collapse,
        sizeScale: lerp(1.04, 0.98, zMix), bright: bright * (0.84 - 0.27 * collapse),
        colA: [0.065, 0.56, 1], colB: [1, 0.64, 0.23], twinkle: 0.28, glintFrac: 0.03,
        swirl: uu * 0.39 * (1 - zMix) + 0.12 * Math.sin(uu * 1.4) * zMix + 1.2 * collapse,
        collapse: collapse * 0.995, center: SINGULARITY,
      }));
      if (resolved > 0.01) {
        ZERO_HEIGHTS.forEach((y, i) => {
          const age = t - 114.8 - 0.19 * i;
          if (age < 0) return;
          const pulse = Math.exp(-age * 4.5);
          glowsOut.push({ pos: [0, y, 0], size: 0.104 + pulse * 0.14, color: [1, 0.57, 0.16],
            alpha: (0.36 + 0.83 * pulse) * resolved, rays: 0.75 + 0.54 * pulse });
        });
      }
      fluidGain = this.renderer.fluid.enabled ? (0.90 - 0.67 * zMix) * (1 - smoothstep(126.6, 129.3, t)) : 0;
      trail.tau = lerp(0.60, 0.34, collapse); trail.soft = 0.29;
      post.bloomStrength = 0.73; post.reflect = 0.52 * (1 - 0.4 * collapse); post.saturation = 1.08;
      post.exposure = 1 - 0.28 * collapse;
      post.fogColor = [0.19, 0.37, 0.74];
      // singularity core after collapse
      if (t >= 129.2) {
        const beat = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin((t - 129.35) * Math.PI * 2 * 1.55)), 2);
        const grow = smoothstep(129.2, 131.15, t);
        glowsOut.push({ pos: [SINGULARITY[0], SINGULARITY[1], 0], size: 0.16 + 0.34 * grow, color: [1.0, 0.94, 0.84], alpha: (0.45 + 0.55 * beat) * smoothstep(129.2, 129.6, t) * (1 + 0.6 * smoothstep(130.6, 131.2, t)), rays: 1.4 });
      }
    } else {
      // ================= FINALE + FREE MODE =================
      const freeU = Math.max(0, t - T.free);
      if (t < T.detonate) {
        const inhale = smoothstep(130.03, T.detonate, t);
        glowsOut.push({ pos: SINGULARITY, color: [1, .83, .53],
          size: .19 - .11 * inhale, alpha: .68 + inhale, rays: .62 + inhale });
      }
      // The dedication gets a full quiet read; no text over the finale.
      const duckMain = smoothstep(145.1, 146.28, t);
      const reprise = this.lastUserFire < T.free && !this.press && this.showStartOffset < TOTAL_DURATION
        ? smoothstep(153.22, 153.87, t) * (1 - smoothstep(154.04, 155.06, t)) : 0;
      const duckSub = smoothstep(144.5, 145.34, t);
      stars.intensity = 0.23 + 0.19 * smoothstep(131.2, 135.5, t) + 0.22 * smoothstep(0, 4, freeU);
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
      const mainBright = smoothstep(131.2, 131.5, t) * (0.92 + 0.08 * Math.sin(t * 1.1)) * (1 - 0.35 * fuseK) * Math.max(1 - duckMain, fuseK, reprise);
      if (t >= 131.2 && mainBright > 0.001) {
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
            bright: 0.58 * smoothstep(137.9, 138.6, t) * (1 - duckSub), colA: [1.0, 0.83, 0.58], colB: [1.0, 0.86, 0.68],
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
            bright: 0.6 * smoothstep(139.8, 140.4, t) * (1 - duckSub), colA: [1.0, 0.86, 0.66], colB: [1.0, 0.92, 0.82],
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
            spread: 0.0, sizeScale: 0.8, bright: 0.158 * ap * (0.86 + 0.14 * Math.sin(t * 1.3)) * (1 - duckMain),
            colA: [1.0, 0.8, 0.5], colB: [1.0, 0.64, 0.68], twinkle: 0.85, glintFrac: 0.08,
            swirl: 0.028 * Math.sin(t * 0.5),
          }));
        }
      }
      photo = { alpha: smoothstep(138.8, 140.6, t) * (1 - duckSub), glow: 1.0 };
      skylineVal = smoothstep(131.25, 135.3, t);
      f.harbour = {
        ignition: this.ignition,
        lights: this.lightEvents.filter(e => t - e.time < 3.8).map(e => ({
          ...e, age: t - e.time, power: e.power * Math.exp((e.time - t) * 1.28),
        })).sort((a, b) => b.power - a.power).slice(0, 5),
        dusk: smoothstep(153, 158, t),
        // Leave the crown below the last line of a long dedication.
        letter: this.longBlessing
          ? smoothstep(136.3, 139.2, t) * (1 - smoothstep(145.3, 147.1, t)) : 0,
      };
      trail.tau = 0.37; trail.soft = 0.076;
      sparkOpts = { sizeScale: 1.06, stretchScale: 1.24, gain: 1.27 };
      post.bloomStrength = 0.86; post.reflect = 1.02; post.saturation = 1.08;
      post.fogColor = [0.22, 0.38, 0.7];
      post.exposure = 0.97;
      const preDip = smoothstep(150.9, 151.92, t) * (1 - smoothstep(152.19, 152.32, t));
      post.exposure *= 1 - 0.32 * preDip;
      post.ripple = 0.86;

    }

    // ---- rocket head glows (all acts) ----
    for (const r of this.rockets) {
      if (r.done || r.cu >= 1) continue;
      glowsOut.push({ pos: [r.cx, r.cy, 0], size: 0.24, color: [1.0, 0.78, 0.44], alpha: 0.76, rays: 1.1 });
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

    post.bloomStrength *= t >= T.finale ? 0.56 : 0.38;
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

function dxOrZero(p: PressState | null): number { return p ? 0 : 0; }
function dyOrZero(p: PressState | null): number { return p ? 0 : 0; }
function lerpCol(a: [number, number, number], b: [number, number, number], k: number): [number, number, number] {
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}
