import type { ShellDef, ShellKind } from '../show/fireworks';
import { hashString, mulberry32 } from '../engine/math';
import { locale } from '../i18n/locale';

export interface AIResult {
  title: string;
  def: ShellDef;
  tags: string[];
  note: string;
  source: 'local' | 'llm';
}

type PaletteKey = 'gold' | 'ice' | 'rose' | 'emerald' | 'violet' | 'vermilion' | 'platinum' | 'spectrum';

interface Palette {
  key: PaletteKey;
  name: string;
  colors: string[];
  adj: string[];
}

const PALETTES: Record<PaletteKey, Palette> = {
  gold: { key: 'gold', name: '流金', colors: ['#FFE2B0', '#FFC470', '#FFF2DC'], adj: ['炽金', '流金', '琥珀'] },
  ice: { key: 'ice', name: '霜蓝', colors: ['#BFE6FF', '#FFFFFF', '#8FD0FF'], adj: ['冰蓝', '霜银', '月白'] },
  rose: { key: 'rose', name: '玫瑰', colors: ['#FF9FB4', '#FFD7C8', '#FF6F91'], adj: ['玫瑰', '绯色', '蔷薇'] },
  emerald: { key: 'emerald', name: '极光绿', colors: ['#74F2B8', '#FFE08A', '#D9FFF0'], adj: ['翡翠', '极光', '松石'] },
  violet: { key: 'violet', name: '星云紫', colors: ['#C7A6FF', '#FFD9B0', '#8E9BFF'], adj: ['紫罗兰', '星云', '暮霭'] },
  vermilion: { key: 'vermilion', name: '朱砂', colors: ['#FF8C5A', '#FFD08A', '#FFE9D6'], adj: ['朱砂', '赤焰', '丹霞'] },
  platinum: { key: 'platinum', name: '月钻', colors: ['#FFFFFF', '#FFEBD0', '#D8E6FF'], adj: ['铂金', '月钻', '白昼'] },
  spectrum: { key: 'spectrum', name: '虹彩', colors: ['#FF8C6E', '#FFD36B', '#6FF0B4', '#6FC8FF', '#C4A2FF', '#FF9DB0'], adj: ['虹彩', '万象', '糖果'] },
};

const KIND_NOUN: Record<ShellKind, string> = {
  peony: '牡丹', chrysanthemum: '金菊', willow: '柳雨', ring: '光环', palm: '棕榈',
  crossette: '裂星', heart: '心焰', star: '星芒', spiral: '星旋', saturn: '行星环',
  doubleHelix: '双螺旋', butterfly: '蝶影',
};

// Match named shapes before associations like rain or a wish. A phrase
// pasted into a different edition should still describe the same firework.
const wholeSky = /\b(?:(?:whole|entire) (?:night )?sky|fill the sky|grand finale)\b|空いっぱい|空一面|夜空(?:を埋め|全体|ぜんぶ|すべて)/;
const KIND_WORDS: [ShellKind, RegExp][] = [
  ['doubleHelix', /双螺旋|螺旋星云|\b(?:double[ -]*helix|dna)\b|[二2]重(?:らせん|螺旋|ラセン)|ダブルヘリックス/],
  ['saturn', /\b(?:saturn|planets?|planetary)\b|土星|惑星/],
  ['heart', /\bhearts?\b|ハート|はーと|[❤♥]/],
  ['ring', /\b(?:rings?|circles?|halos?|wreaths?)\b|指輪|リング|輪っか|光の輪|円形/],
  ['butterfly', /\bbutterfl(?:y|ies)\b|ちょうちょ|チョウ|バタフライ/],
  ['spiral', /\b(?:spirals?|swirls?|vortex|galax(?:y|ies)|milky way)\b|渦|らせん|螺旋|銀河|スパイラル/],
  ['star', /\bstars?\b|星[型形]|流れ星|星の形|お星さま|スター/],
  ['willow', /\b(?:willows?|waterfalls?|cascades?)\b|しだれ柳|しだれやなぎ|ヤナギ|滝/],
  ['palm', /\b(?:palms?|palm trees?|fountains?)\b|ヤシ|椰子|噴水/],
  ['crossette', /\b(?:crossettes?|crackl(?:e|ing)|split burst)\b|クロセット|分裂|連発/],
  ['chrysanthemum', /\b(?:chrysanthemums?|dandelions?)\b|大輪|菊花/],
  ['peony', /\bpeon(?:y|ies)\b|ぼたん|ボタン|牡丹/],
  ['heart', /心|爱|恋|喜欢|告白|心动|怦然|怦|爱你/],
  ['doubleHelix', /缠绕|相依|永远|我们|默契|同行|牵手|羁绊|双人/],
  ['ring', /环|圈|戒指|圆满|花环|月轮/],
  ['butterfly', /蝴蝶|蝶|翩|自由|破茧/],
  ['star', /星芒|五角星|愿望|许愿|许个愿|许愿星/],
  ['spiral', /旋|涡|星系|银河|时空|穿越|流年|年轮/],
  ['saturn', /土星|行星|守护星|宇宙/],
  ['willow', /柳|垂|雨|落|瀑布|思念|想你|慢慢|流苏/],
  ['palm', /棕榈|树|盛放|泉|喷泉/],
  ['crossette', /裂|连珠|连环|狂欢|派对|炸裂|爆裂/],
  ['chrysanthemum', /菊|蒲公英|繁花|绽放|灿烂|盛大/],
  ['heart', /\b(?:love|valentine|sweetheart)\b|愛|好き|恋人/],
  ['ring', /\b(?:proposal|propose|marry me)\b|プロポーズ|結婚して/],
  ['star', /\bwish(?:es)?\b|願い|星(?!雲|空)/],
  ['chrysanthemum', wholeSky],
  ['willow', /\b(?:rain|falling|far away|faraway|long[ -]distance)\b|遠く|遠方|遠い|会いたい/],
  ['peony', /圆|满|花/],
];

const PAL_WORDS: [PaletteKey, RegExp][] = [
  ['platinum', /\b(?:white gold|platinum|diamond|moonlight|white)\b|白金|プラチナ|純白|月明かり|ホワイト/],
  ['spectrum', /\b(?:rainbows?|spectrum|multicolou?red|colourful|colorful)\b|レインボー|カラフル|七色/],
  ['gold', /\b(?:gold(?:en)?|amber|champagne|honey|yellow|sunset)\b|ゴールド|こがね|黄色|琥珀/],
  ['ice', /\b(?:ice|icy|blue|silver|frost(?:y)?|snow|cyan|aqua|ocean|teal)\b|氷|青|水色|銀(?!河)|ブルー|シルバー/],
  ['rose', /\b(?:rose|pink|blush|peach|cherry blossom)\b|バラ|ばら色|薔薇|桜|ピンク|ローズ/],
  ['emerald', /\b(?:emerald|green|mint|aurora|jade|forest)\b|緑|グリーン|エメラルド|オーロラ/],
  ['violet', /\b(?:violet|purple|lavender|lilac|nebula|indigo)\b|パープル|ラベンダー|すみれ/],
  ['vermilion', /\b(?:red|orange|scarlet|crimson|vermilion|ruby|fire)\b|オレンジ|レッド|紅/],
  ['gold', /金|琥珀|暖|落日|黄昏|夕阳|香槟|流金|富|暴富/],
  ['ice', /冰|蓝|雪|霜|银|月白|海|潮|极光蓝|冷/],
  ['rose', /玫瑰|粉|樱|桃|蔷薇|绯|浪漫/],
  ['emerald', /绿|极光|翡翠|森|春|松石|生机/],
  ['violet', /紫|星云|梦|暮|霾|夜/],
  ['vermilion', /红|朱|赤|焰|火|鸿运|新年/],
  ['platinum', /白金|白|钻|雪白|月光|银白|纯白/],
  ['spectrum', /彩虹|虹|缤纷|糖果|五彩|彩色|万象/],
];

function pickKind(text: string): { kind: ShellKind; matched: boolean } {
  for (const [kind, re] of KIND_WORDS) {
    if (re.test(text)) return { kind, matched: true };
  }
  return { kind: 'peony', matched: false };
}

function pickPalette(text: string): Palette | null {
  for (const [key, re] of PAL_WORDS) {
    if (re.test(text)) return PALETTES[key];
  }
  return null;
}

const shapes: Record<ShellKind, [string, string]> = {
  peony: ['Peony', '牡丹'], chrysanthemum: ['Chrysanthemum', '菊'], willow: ['Willow', 'しだれ柳'],
  ring: ['Ring', '光の輪'], palm: ['Palm', 'ヤシ'], crossette: ['Crossette', 'クロセット'],
  heart: ['Heart', 'ハート'], star: ['Star', '星'], spiral: ['Spiral', '渦巻き'],
  saturn: ['Saturn', '土星'], doubleHelix: ['Double Helix', '二重らせん'], butterfly: ['Butterfly', '蝶'],
};
const shades: Record<PaletteKey, [string, string]> = {
  gold: ['Golden', '金色'], ice: ['Ice-Blue', 'アイスブルー'], rose: ['Rose', 'バラ色'],
  emerald: ['Emerald', '翡翠色'], violet: ['Violet', 'すみれ色'], vermilion: ['Scarlet', '朱色'],
  platinum: ['Platinum', '白銀'], spectrum: ['Rainbow', '虹色'],
};

/** Deterministic local "firework language" director. Every sentence maps to a unique spec. */
export function directLocal(promptRaw: string): AIResult {
  const prompt = (promptRaw || '').trim().slice(0, 120);
  const seed = hashString(prompt || '2027');
  const rnd = mulberry32(seed);
  // 花火 names the medium in Japanese, not a request for a flame palette.
  const low = prompt.normalize('NFKC').toLowerCase().replace(/[‐‑–—]/g, '-').replace(/花火/g, '');
  const { kind, matched: kindMatched } = pickKind(low);
  let palette = pickPalette(low);
  const gentle = /慢|温柔|缓缓|安静|悄悄|轻轻|微|细雨|别太快|淡淡|ゆっくり|そっと|静か|やさし|優し|穏やか|ふわり|ゆるやか|\b(?:slow(?:ly)?|gentl[ye]|soft(?:ly)?|quiet(?:ly)?|delicate|calm|peaceful)\b/.test(low);
  const grand = wholeSky.test(low) || /盛大|震撼|极致|燃|狂|猛烈|整个夜空|炸裂|史诗|最大|漫天|爆|响|狂野|豪華|壮大|派手|巨大|大迫力|大き[ないく]|\b(?:grand|huge|epic|massive|loud|giant|spectacular)\b/.test(low);
  const distant = /远方|异乡|思念|想你|孤独|勿念|安好|保重|好久不见|距离|遠く|遠方|遠い|会いたい|離れた|恋しい|\b(?:far away|faraway|long[ -]distance|distant|miss|missing|miles away)\b/.test(low);
  const festive = /新年|跨年|生日|快乐|庆祝|暴富|上岸|平安|健康|团圆|相聚|恭喜|婚礼|新婚|毕业|年越し|お祝い|誕生日|結婚|おめでとう|正月|卒業|\b(?:new year|birthday|celebrat(?:e|ion)|wedding|party|festive|congratulations|graduation)\b/.test(low);
  const romantic = /浪漫|求婚|告白|爱|喜欢|心动|牵手|一起|永远|我们|想你|愛|好き|恋|ハート|プロポーズ|ロマンチック|\b(?:love|hearts?|romantic|romance|valentine|sweetheart|marry me|proposal|propose)\b/.test(low);

  if (!palette) {
    if (kind === 'heart') palette = PALETTES.rose;
    else if (kind === 'willow') palette = distant ? PALETTES.ice : PALETTES.gold;
    else if (kind === 'doubleHelix' || kind === 'saturn') palette = PALETTES.violet;
    else if (kind === 'butterfly') palette = PALETTES.spectrum;
    else if (festive) palette = PALETTES.vermilion;
    else if (romantic) palette = PALETTES.rose;
    else {
      const fallbackOrder: PaletteKey[] = ['gold', 'rose', 'ice', 'emerald', 'violet', 'spectrum'];
      palette = PALETTES[fallbackOrder[Math.floor(rnd() * fallbackOrder.length)]];
      if (grand && palette.key === 'ice') palette = PALETTES.gold;
    }
  }

  // base tuning per shape
  let count = 380;
  let scale = 1.0;
  let life = 2.5;
  let drag = 1.5;
  let gravity = 1.0;
  let stretch = 0.15;
  let turbulence = 0.34;
  let glitter = 0.16;
  let soundSize = 1.05;
  let ringTilt = 0.28;
  let ringRoll = 0.08;
  switch (kind) {
    case 'peony': count = 390; life = 2.6; break;
    case 'chrysanthemum': count = 560; life = 3.0; drag = 1.6; stretch = 0.16; break;
    case 'willow': count = 380; scale = 1.05; life = 3.8; drag = 1.95; gravity = 1.1; stretch = 0.17; turbulence = 0.28; break;
    case 'ring': count = 290; life = 2.5; drag = 1.52; stretch = 0.12; turbulence = 0.2; ringTilt = 0.24; break;
    case 'palm': count = 86; scale = 1.05; life = 3.0; drag = 1.6; stretch = 0.15; break;
    case 'crossette': count = 28; scale = 0.98; life = 2.0; drag = 1.5; stretch = 0.08; break;
    case 'heart': count = 420; scale = 0.92; life = 2.6; drag = 1.55; stretch = 0.13; turbulence = 0.22; break;
    case 'star': count = 360; scale = 0.86; life = 2.5; drag = 1.6; stretch = 0.12; turbulence = 0.22; break;
    case 'spiral': count = 470; scale = 1.05; life = 2.7; drag = 1.5; stretch = 0.15; ringTilt = 0.46; ringRoll = 0.2; break;
    case 'saturn': count = 440; scale = 0.94; life = 2.5; drag = 1.55; ringTilt = 0.5; ringRoll = 0.25; break;
    case 'doubleHelix': count = 400; scale = 0.94; life = 2.6; drag = 1.52; stretch = 0.15; break;
    case 'butterfly': count = 380; scale = 0.86; life = 2.5; drag = 1.58; stretch = 0.13; break;
  }
  if (gentle) { life *= 1.28; drag *= 1.12; scale *= 0.9; turbulence *= 0.8; count = Math.round(count * 0.86); }
  if (grand) { count = Math.round(count * 1.32); scale *= 1.2; life *= 1.08; glitter = Math.min(0.28, glitter + 0.06); soundSize = 1.45; stretch *= 1.08; }
  if (distant) { scale *= 0.94; life *= 1.14; soundSize = 0.85; glitter = 0.2; }
  if (festive) { count = Math.round(count * 1.12); glitter = Math.min(0.26, glitter + 0.05); soundSize = Math.max(soundSize, 1.15); }

  const colors = [...palette.colors];
  // seeded shuffle of colors so identical sentence always maps to identical shell
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [colors[i], colors[j]] = [colors[j], colors[i]];
  }
  const def: ShellDef = {
    kind, colors: colors.slice(0, 3), count, scale, life, drag, gravity, stretch, turbulence, glitter,
    ringTilt, ringRoll, sfx: 'bigboom', soundSize, seed,
  };

  if (locale !== 'zh') {
    const jp = locale === 'ja';
    const noun = shapes[kind][jp ? 1 : 0];
    const shade = shades[palette.key][jp ? 1 : 0];
    const title = shade + (jp ? 'の' : ' ') + noun;
    const pace = jp ? (gentle ? 'ゆっくり' : grand ? '盛大' : '標準')
      : (gentle ? 'Slow' : grand ? 'Grand' : 'Steady');
    const mood = jp ? (distant ? '遠くへ' : festive ? 'お祝い' : romantic ? '恋' : '自由')
      : (distant ? 'Far away' : festive ? 'Celebration' : romantic ? 'Love' : 'Free');
    const note = jp
      ? (gentle ? '光の尾を長く残して、ゆっくりと舞い落ちます。'
        : grand ? 'ひときわ多くの火の粉が、空いっぱいに広がります。'
        : distant ? '遠くの人を想って、音を抑え、余韻を長めに。'
        : '空に咲いた光が、ゆっくりと琥珀色に変わります。')
      : (gentle ? 'The sparks drift down slowly, leaving long trails of light.'
        : grand ? 'More sparks spread in a wide arc across the sky.'
        : distant ? 'A softer boom, with a little more time for the sparks to fade.'
        : 'Watch the sparks turn to amber as they cool.');
    return { title, def, tags: [noun, shade, pace, mood], note, source: 'local' };
  }

  const palAdj = palette.adj[Math.floor(rnd() * palette.adj.length)];
  let noun = KIND_NOUN[kind];
  if (!kindMatched) {
    // pick a more poetic noun for free-form prompts
    const poetic: Record<string, string> = { gold: '星瀑', rose: '花信', ice: '霜月', emerald: '春信', violet: '夜航', vermilion: '赤焰', platinum: '月钻', spectrum: '万象' };
    noun = poetic[palette.key] ?? noun;
  }
  let title = palAdj + noun;
  if (grand) title = title + ' · 盛大';
  else if (gentle) title = title + ' · 慢版';
  else if (distant) title = title + ' · 远方';

  const tags = [noun, palette.name, gentle ? '缓' : grand ? '烈' : '中', distant ? '远方' : festive ? '庆' : romantic ? '浪漫' : '自由'];
  const notes: string[] = [];
  notes.push(gentle ? '放慢下坠与冷却，让尾焰多停留一会儿' : grand ? '加密星数并放大爆幅，用一次慢动作收束' : '按标准节奏铺开');
  notes.push(distant ? '压低亮度，更像远方传来的回声' : romantic ? '花瓣层叠，余光收成暖色' : '黑体降温至琥珀余烬');
  return { title, def, tags, note: notes.join('；'), source: 'local' };
}

// ---------------- optional LLM backend (OpenAI-compatible) ----------------
export interface LLMConfig { baseUrl: string; model: string; apiKey: string; }
// Optional credentials live only as long as the tab. Drop the previous
// persistent setting without reading its contents.
try { if (typeof window !== 'undefined') window.localStorage.removeItem('ember.llm.v1'); } catch { /* disabled storage */ }
let sessionConfig: LLMConfig | null = null;
export function loadLLMConfig() { return sessionConfig; }
export function saveLLMConfig(cfg: LLMConfig | null) { sessionConfig = cfg; }

const KINDS: ShellKind[] = ['peony', 'chrysanthemum', 'willow', 'ring', 'palm', 'crossette', 'heart', 'star', 'spiral', 'saturn', 'doubleHelix', 'butterfly'];
const prose = {
  zh: { language: 'Simplified Chinese', title: 14, note: 40 },
  ja: { language: 'Japanese', title: 18, note: 48 },
  en: { language: 'English', title: 36, note: 96 },
}[locale];
const SYSTEM_PROMPT = [
  'Design one firework for the user. Reply with one JSON object, without Markdown.',
  'Write title, tags and note in ' + prose.language + ', even if the request uses another language.',
  'Give it a poetic title of up to ' + prose.title + ' characters, 3 or 4 short tags and a one-sentence note of up to ' + prose.note + ' characters.',
  'Use one of these exact values for kind: ' + KINDS.join(', ') + '.',
  'Provide colors as an array of 1 to 3 bright #RRGGBB values. Prefer gold, champagne, rose and ice blue.',
  'Use numeric fields count 100–700, scale 0.6–1.5, life 1.8–4.5, drag 1.2–2.2, gravity 0.7–1.3, turbulence 0.15–0.6, stretch 0.08–0.2, glitter 0–0.3.',
].join(' ');

function clampNum(v: unknown, a: number, b: number, d: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return d;
  return Math.min(b, Math.max(a, n));
}

/** Ask an OpenAI-compatible endpoint for a structured firework; returns null on any failure. */
export async function directWithLLM(prompt: string, cfg: LLMConfig): Promise<AIResult | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 14000);
  try {
    const base = cfg.baseUrl.replace(/\/+$/, '');
    const url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: 'Bearer ' + cfg.apiKey } : {}),
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.85,
        max_tokens: 380,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json() as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content || '';
    const m = /\{[\s\S]*\}/.exec(text);
    if (!m) return null;
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const kind = KINDS.includes(j.kind as ShellKind) ? (j.kind as ShellKind) : 'peony';
    let colors = Array.isArray(j.colors) ? j.colors.filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 3) : [];
    if (!colors.length) colors = PALETTES.gold.colors.slice(0, 3);
    const fallback = directLocal(prompt);
    const def: ShellDef = {
      kind,
      colors,
      count: Math.round(clampNum(j.count, 100, 720, fallback.def.count ?? 380)),
      scale: clampNum(j.scale, 0.55, 1.6, 1.0),
      life: clampNum(j.life, 1.6, 4.8, 2.6),
      drag: clampNum(j.drag, 1.1, 2.3, 1.5),
      gravity: clampNum(j.gravity, 0.5, 1.4, 1.0),
      turbulence: clampNum(j.turbulence, 0.1, 0.7, 0.32),
      stretch: clampNum(j.stretch, 0.06, 0.22, 0.15),
      glitter: clampNum(j.glitter, 0, 0.35, 0.16),
      sfx: 'bigboom', soundSize: 1.25, seed: hashString(prompt + 'llm'),
    };
    const clean = (s: unknown, limit: number) => typeof s === 'string' ? s.replace(/[<>]/g, '').trim().slice(0, limit) : '';
    const title = clean(j.title, prose.title) || fallback.title;
    const labels = Array.isArray(j.tags) ? j.tags.map(t => clean(t, prose.title)).filter(Boolean).slice(0, 4) : [];
    const tags = labels.length ? labels : fallback.tags;
    const note = clean(j.note, prose.note) || fallback.note;
    return { title, def, tags, note, source: 'llm' };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function directSmart(prompt: string): Promise<AIResult> {
  const cfg = loadLLMConfig();
  if (cfg) {
    const r = await directWithLLM(prompt, cfg);
    if (r) return r;
  }
  return directLocal(prompt);
}
