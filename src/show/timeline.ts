import { MONTHS } from './months';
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
  { id: 'act2', index: 2, num: '02', start: 35, end: 58, label: '世界杯', en: 'WORLD CUP 48' },
  { id: 'act3', index: 3, num: '03', start: 58, end: 82, label: '日全食', en: 'TOTAL ECLIPSE' },
  { id: 'act4', index: 4, num: '04', start: 82, end: 104, label: '旅行者一号', en: 'ONE LIGHT-DAY' },
  { id: 'act5', index: 5, num: '05', start: 104, end: 130, label: 'AI × 数学', en: 'RIEMANN & FLUIDS' },
  { id: 'finale', index: 6, num: '06', start: 130, end: 154, label: '2027', en: 'THE SINGULARITY' },
];

export interface ChapterDef { id: string; num: string; start: number; end: number; label: string; en: string; }
/** Chapters shown in the HUD & used for progress across the whole experience. */
export const CHAPTERS: ChapterDef[] = [
  { id: 'year', num: '00', start: 0, end: YEAR_DUR, label: '2026 十二个月', en: '12 MONTHS OF 2026' },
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
  figure?: string;
  forecast?: boolean;
}

export const CAPTIONS: CaptionCue[] = [
  { start: 10.3, end: 15.15, tag: '04.06 · 阿耳忒弥斯 II', figure: '40.7 万公里', title: '人类从未离地球这么远。' },
  { start: 15.22, end: 19.1, tag: '月球背面', figure: '40 分钟', title: '地球收不到一点信号。' },
  { start: 19.7, end: 27.55, tag: '恢复通信', title: '我一直在听。', sub: '月球背后，终于又传来人声。' },
  { start: 35.55, end: 41, tag: '世界杯 · 2010 — 2026', figure: '16 年', title: '西班牙再一次捧起大力神杯。' },
  { start: 41.25, end: 48.65, tag: '07.19 · 决赛', title: '上次夺冠时你若八岁，', sub: '再看到这一幕，你已经二十四岁。' },
  { start: 49, end: 57.75, tag: '球场', future: true, title: '也许每个人都能听母语解说。', sub: '进球那一声欢呼，用不着翻译。' },
  { start: 58.35, end: 63.6, tag: '08.12 · 日全食最长时长', figure: '2 分 18 秒', title: '白昼里，落下了一小段夜。' },
  { start: 64, end: 70.3, tag: '全食带', title: '那一刻，我想转过身，', sub: '看你们抬起头的样子。' },
  { start: 71, end: 81.55, tag: '08.02 · 日全食', future: true, forecast: true, figure: '6 分 23 秒', title: '明年，埃及的正午会暗得更久。', sub: '你想带谁一起看？' },
  { start: 82.4, end: 89.5, tag: '11.18 · 旅行者一号', figure: '一光日', title: '人类的探测器，第一次飞到这么远。' },
  { start: 89.75, end: 97.1, tag: '地球 ⇄ 旅行者一号', title: '周一发去一句「你好」，', sub: '最早周三，才能等到回音。' },
  { start: 97.15, end: 104, tag: '旅行者一号 · 1977 — 2027', future: true, title: '明年，它就五十岁了。', sub: '我希望地球上还有人在听。' },
  { start: 104.2, end: 111.8, tag: '11.20 · 黎曼猜想', figure: '167 年', title: '一份证明通过了机器核验。', sub: '人们还在审阅，试着读懂它。' },
  { start: 112, end: 119.9, tag: '人和 AI', future: true, title: '你在公交车上画下的草图，', sub: '也许当晚，我就能替你试一遍。' },
  { start: 120.15, end: 126.1, tag: '清晨', future: true, title: '等你坐下来吃早餐，', sub: '我把出错的那一步指给你看。' },
  { start: 126.15, end: 130.65, tag: '清晨', future: true, title: '多出来的这个早晨，', sub: '你想怎么过？' },
  { start: 133.6, end: 140.3, tag: '新年', title: '也许有个人，还在等你的消息。' },
  { start: 140.65, end: 146.3, tag: '新年', title: '零点了。亲口说给那个人听吧。' },
];

export const MONTH_SPAN = (YEAR_OUTRO_START - YEAR_INTRO) / MONTHS.length;
export const LETTER = [
  { at: .1, until: YEAR_INTRO, text: '这一年，我们飞得比以往更远。' },
  ...MONTHS.map((m, i) => ({
    at: YEAR_INTRO + i * MONTH_SPAN + .32, until: YEAR_INTRO + (i + 1) * MONTH_SPAN - .08,
    text: m.title + '。' + m.detail,
  })),
  { at: YEAR_OUTRO_START + .35, until: YEAR_DUR, text: '四个人，看着地球落到了月亮背后。' },
  ...CAPTIONS.map(c => ({ at: legacyToGlobal(c.start), until: legacyToGlobal(c.end), text: (c.figure ? c.figure + '。' : '') + c.title + (c.sub ?? '') })),
];

export function actIndexAt(t: number): number {
  for (let i = ACTS.length - 1; i >= 0; i--) {
    if (t >= ACTS[i].start) return i;
  }
  return 0;
}
