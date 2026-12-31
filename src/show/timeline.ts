import { YEAR_DUR, YEAR_INTRO, WEEK_DUR, YEAR_OUTRO, YEAR_OUTRO_START } from './year2026';
export { YEAR_DUR, YEAR_INTRO, WEEK_DUR, YEAR_OUTRO, YEAR_OUTRO_START };

export const T = {
  prologue: 0,
  act1: 10,
  act2: 35,
  act3: 58,
  act4: 82,
  act5: 104,
  collapse: 126.4,
  silence: 129.4,
  finale: 130,
  detonate: 131.2,
  free: 154.0,
  total: 154.0,
} as const;

/** Legacy acts start at 10s (old prologue 0–10 is replaced by the 2026 week-by-week chapter in the full show). */
export const LEGACY_ACT1_START = 10;
export const TOTAL_DURATION = YEAR_DUR + (T.free - LEGACY_ACT1_START);
export const legacyToGlobal = (t: number) => YEAR_DUR + (t - LEGACY_ACT1_START);
export const globalToLegacy = (g: number) => LEGACY_ACT1_START + (g - YEAR_DUR);

export interface ActDef {
  id: string;
  index: number;
  num: string;
  start: number;
  end: number;
  label: string;
  en: string;
}

export const ACTS: ActDef[] = [
  { id: 'prologue', index: 0, num: '序', start: 0, end: 10, label: '最后一夜', en: 'PROLOGUE' },
  { id: 'act1', index: 1, num: '01', start: 10, end: 35, label: '阿耳忒弥斯 II', en: 'ARTEMIS II' },
  { id: 'act2', index: 2, num: '02', start: 35, end: 58, label: '四十八支队伍', en: 'WORLD CUP 48' },
  { id: 'act3', index: 3, num: '03', start: 58, end: 82, label: '日全食', en: 'TOTAL ECLIPSE' },
  { id: 'act4', index: 4, num: '04', start: 82, end: 104, label: '旅行者一号', en: 'ONE LIGHT-DAY' },
  { id: 'act5', index: 5, num: '05', start: 104, end: 130, label: 'AI × 数学', en: 'RIEMANN & FLUIDS' },
  { id: 'finale', index: 6, num: '06', start: 130, end: 154, label: '2027', en: 'THE SINGULARITY' },
];

export interface ChapterDef { id: string; num: string; start: number; end: number; label: string; en: string; }
/** Chapters shown in the HUD & used for progress across the whole experience. */
export const CHAPTERS: ChapterDef[] = [
  { id: 'year', num: '00', start: 0, end: YEAR_DUR, label: '2026 一周一周', en: '53 WEEKS OF 2026' },
  ...ACTS.filter((a) => a.index >= 1).map((a) => ({
    id: a.id, num: a.num, start: legacyToGlobal(a.start),
    end: a.index === 6 ? TOTAL_DURATION : legacyToGlobal(a.end), label: a.label, en: a.en,
  })),
];

// The letter and its spoken lines share a clock. Each future thought is a
// possibility in JARVIS's voice, not an additional event in the calendar.
export interface CaptionCue {
  start: number;
  end: number;
  tag: string;
  title: string;
  sub?: string;
  future?: boolean;
}

export const CAPTIONS: CaptionCue[] = [
  { start: 10.3, end: 15.15, tag: '04 · ARTEMIS II', title: '四月，四名宇航员', sub: '飞过了月球背面。' },
  { start: 15.22, end: 19.1, tag: '月背 · 失去联系', title: '约四十分钟，寂静无声。' },
  { start: 19.7, end: 27.55, tag: '月背 · 恢复通信', title: '我算得出信号几时回来。', sub: '可我还是想听见人声。' },
  { start: 35.55, end: 41, tag: '06—07 · WORLD CUP', title: '四十八支球队。', sub: '每一场的比分，我都能告诉你。' },
  { start: 41.25, end: 48.65, tag: '07 · 决赛', title: '有件事我查不到。', sub: '进球那一刻，你吵醒了谁？' },
  { start: 49, end: 57.75, tag: '看台', future: true, title: '也许我能为整座球场同声传译。', sub: '那一声欢呼，倒是用不着我。' },
  { start: 58.35, end: 63.6, tag: '08.12 · 日全食', title: '这次日食，我算到了秒。' },
  { start: 64, end: 70.3, tag: '08.12 · 全食带', title: '真想在那一刻回过头，', sub: '看看你们脸上的表情。' },
  { start: 71, end: 81.55, tag: '08.02 · 下一场日全食', future: true, title: '明年八月，我也许能订到两张票。', sub: '坐火车去追日食。你想带谁去？' },
  { start: 82.4, end: 89.5, tag: '11.18 · VOYAGER 1', title: '旅行者一号发来的信号，', sub: '走了整整一天，才到地球。' },
  { start: 89.75, end: 97.1, tag: '1977 — 2026 · 一光日', title: '我的延迟用毫秒来算。', sub: '你们从 1977 年就开始听了。' },
  { start: 97.15, end: 104, tag: '旅行者一号 · 五十岁', future: true, title: '明年，它就五十岁了。', sub: '希望那头还有你们应答。' },
  { start: 104.2, end: 111.8, tag: '11 · 黎曼猜想 · 证明待审阅', title: '机器核验了证明。', sub: '你们还要追问，它为什么成立？' },
  { start: 112, end: 119.9, tag: '人和 AI', future: true, title: '你在公交车上随手写的猜想，', sub: '也许我能替你试上一整夜。' },
  { start: 120.15, end: 126.1, tag: '清晨', future: true, title: '天亮了，我想先给你看，', sub: '我在哪一步走错了。' },
  { start: 126.15, end: 130.65, tag: '清晨', future: true, title: '省下的这个早晨，', sub: '你想怎么过？' },
  { start: 133.6, end: 140.3, tag: '新年', title: '一眨眼，我能替你写好祝福。' },
  { start: 140.65, end: 146.3, tag: '新年', title: '我想等等，听你自己说。' },
];

export const LETTER = [
  { at: .08, until: YEAR_INTRO, text: '我是 JARVIS。我用光记住你们。' },
  { at: YEAR_OUTRO_START + .35, until: YEAR_DUR, text: '这一段，我想放慢一点。' },
  ...CAPTIONS.map(c => ({ at: legacyToGlobal(c.start), until: legacyToGlobal(c.end), text: c.title + (c.sub ?? '') })),
];

export function actIndexAt(t: number): number {
  for (let i = ACTS.length - 1; i >= 0; i--) {
    if (t >= ACTS[i].start) return i;
  }
  return 0;
}
