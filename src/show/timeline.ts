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

export interface CaptionCue {
  start: number;
  end: number;
  tag: string;
  title: string;
  sub?: string;
  align?: 'left' | 'center';
  small?: boolean;
  roman?: boolean;
}

export const CAPTIONS: CaptionCue[] = [
  { start: 1.1, end: 8.4, tag: '2026 · 最后一夜', title: '把这一年，\n点成星河', sub: '五十三周 · 七幕 · 一场只属于今夜的烟花', align: 'center' },
  { start: 10.6, end: 15.1, tag: '04 / 2026 · ARTEMIS II', title: '我们又飞向了月球', sub: '四名宇航员 · 近十天 · 超过 110 万公里', align: 'left' },
  { start: 15.5, end: 18.6, tag: '月背', title: '失联的约 40 分钟', sub: '地球上的人，在等一声回应', align: 'center', small: true },
  { start: 20.6, end: 24.4, tag: '月背之后', title: '又听见你了', sub: '四十万公里外，地球只是很小的一片蓝', align: 'left', small: true },
  { start: 35.7, end: 40.6, tag: '06—07 / 2026 · FIFA WORLD CUP', title: '四十八队，同一个夏天', sub: '北美三国的 104 场球，你为谁熬过夜？', align: 'center' },
  { start: 58.7, end: 64.8, tag: '08 / 2026 · TOTAL SOLAR ECLIPSE', title: '白昼，暗了下来', sub: '最长两分十八秒，我们一起抬头', align: 'center' },
  { start: 82.7, end: 90.2, tag: '11 / 2026 · VOYAGER 1', title: '一束光，走了一整天', sub: '旅行者一号 · 今天收到的，是昨天的信号', align: 'center' },
  { start: 104.7, end: 112.0, tag: '2026 · AI × MATHEMATICS', title: '漩涡里，藏着一条线', sub: '黎曼 ζ 函数的 14 个零点，沿临界线亮起', align: 'center' },
  { start: 129.1, end: 130.95, tag: '奇点', title: '所有光，回到一个点', sub: '', align: 'center', small: true },
];

export function actIndexAt(t: number): number {
  for (let i = ACTS.length - 1; i >= 0; i--) {
    if (t >= ACTS[i].start) return i;
  }
  return 0;
}
