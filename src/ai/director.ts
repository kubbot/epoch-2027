import type { ShellDef, ShellKind } from '../show/fireworks';
import { hashString, mulberry32 } from '../engine/math';

export interface AIResult {
  title: string;
  def: ShellDef;
  tags: string[];
  note: string;
  source: 'local' | 'llm';
}

interface Palette {
  key: string;
  name: string;
  colors: string[];
  adj: string[];
}

const PALETTES: Record<string, Palette> = {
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

const KIND_WORDS: [ShellKind, RegExp][] = [
  ['heart', /心|爱|恋|喜欢|告白|心动|怦然|怦|爱你/],
  ['doubleHelix', /双螺旋|螺旋星云|dna|缠绕|相依|永远|我们|默契|同行|牵手|羁绊|双人/i],
  ['ring', /环|圈|戒指|圆满|花环|月轮/],
  ['butterfly', /蝴蝶|蝶|翩|自由|破茧/],
  ['star', /星芒|五角星|愿望|许愿|许个愿|许愿星/],
  ['spiral', /旋|涡|星系|银河|时空|穿越|流年|年轮/],
  ['saturn', /土星|行星|守护星|宇宙/],
  ['willow', /柳|垂|雨|落|瀑布|思念|想你|慢慢|流苏/],
  ['palm', /棕榈|树|盛放|泉|喷泉/],
  ['crossette', /裂|连珠|连环|狂欢|派对|炸裂|爆裂/],
  ['chrysanthemum', /菊|蒲公英|繁花|绽放|灿烂|盛大/],
  ['peony', /牡丹|圆|满|花/],
];

const PAL_WORDS: [string, RegExp][] = [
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

/** Deterministic local "firework language" director. Every sentence maps to a unique spec. */
export function directLocal(promptRaw: string): AIResult {
  const prompt = (promptRaw || '').trim().slice(0, 120);
  const seed = hashString(prompt || '2027');
  const rnd = mulberry32(seed);
  const low = prompt.toLowerCase();
  const { kind, matched: kindMatched } = pickKind(low);
  let palette = pickPalette(low);
  const gentle = /慢|温柔|缓缓|安静|悄悄|轻轻|微|细雨|别太快|淡淡/.test(low);
  const grand = /盛大|震撼|极致|燃|狂|猛烈|整个夜空|炸裂|史诗|最大|漫天|爆|响|狂野/.test(low);
  const distant = /远方|异乡|思念|想你|孤独|勿念|安好|保重|好久不见|距离/.test(low);
  const festive = /新年|跨年|生日|快乐|庆祝|暴富|上岸|平安|健康|团圆|相聚|恭喜|婚礼|新婚|毕业/.test(low);
  const romantic = /浪漫|求婚|告白|爱|喜欢|心动|牵手|一起|永远|我们|想你/.test(low);
  const vow = /求婚|在一起|嫁给我|仪式/.test(low);

  if (!palette) {
    if (kind === 'heart') palette = PALETTES.rose;
    else if (kind === 'willow') palette = distant ? PALETTES.ice : PALETTES.gold;
    else if (kind === 'doubleHelix' || kind === 'saturn') palette = PALETTES.violet;
    else if (kind === 'butterfly') palette = PALETTES.spectrum;
    else if (festive) palette = PALETTES.vermilion;
    else if (romantic) palette = PALETTES.rose;
    else {
      const fallbackOrder = ['gold', 'rose', 'ice', 'emerald', 'violet', 'spectrum'];
      palette = PALETTES[fallbackOrder[Math.floor(rnd() * fallbackOrder.length)]];
    }
  }
  if (grand && palette.key === 'ice' && !/冰|蓝|雪|银/.test(low)) palette = PALETTES.gold;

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
  if (!kindMatched) {
    // sentences without an explicit shape still get a signature form from feeling
    if (vow || romantic) { /* keep whatever rnd picked? default peony; upgrade to heart on explicit love words */ }
  }
  if (vow) { /* ring or heart already picked by words */ }

  if (gentle) { life *= 1.28; drag *= 1.12; scale *= 0.9; turbulence *= 0.8; count = Math.round(count * 0.86); }
  if (grand) { count = Math.round(count * 1.32); scale *= 1.2; life *= 1.08; glitter = Math.min(0.28, glitter + 0.06); soundSize = 1.45; stretch *= 1.08; }
  if (distant) { scale *= 0.94; life *= 1.14; soundSize = 0.85; glitter = 0.2; }
  if (festive) { count = Math.round(count * 1.12); glitter = Math.min(0.26, glitter + 0.05); soundSize = Math.max(soundSize, 1.15); }
  if (romantic && kind !== 'heart' && !kindMatched) { /* palette already rose */ }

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
const LLM_KEY = 'ember.llm.v1';

export function loadLLMConfig(): LLMConfig | null {
  try {
    const raw = localStorage.getItem(LLM_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as LLMConfig;
    if (!c || !c.baseUrl || !c.model) return null;
    return { baseUrl: String(c.baseUrl).slice(0, 200), model: String(c.model).slice(0, 80), apiKey: String(c.apiKey || '').slice(0, 300) };
  } catch { return null; }
}
export function saveLLMConfig(cfg: LLMConfig | null) {
  try {
    if (!cfg) localStorage.removeItem(LLM_KEY);
    else localStorage.setItem(LLM_KEY, JSON.stringify(cfg));
  } catch { /* ignore */ }
}

const KINDS: ShellKind[] = ['peony', 'chrysanthemum', 'willow', 'ring', 'palm', 'crossette', 'heart', 'star', 'spiral', 'saturn', 'doubleHelix', 'butterfly'];
const SYSTEM_PROMPT = [
  '你是一位世界级烟花导演。把用户一句话转成唯一一枚烟花的 JSON 参数。',
  '只输出一个 JSON 对象，不要解释或 Markdown。字段：',
  'title: 中文诗意名字（≤10字）；kind: 以下之一 ' + KINDS.join('/') + '；',
  'colors: 1-3 个 #RRGGBB 颜色（优先高亮度暖金、香槟、玫瑰、冰蓝，避免灰暗）；',
  'count: 100-700；scale: 0.6-1.5；life: 1.8-4.5；drag: 1.2-2.2；gravity: 0.7-1.3；turbulence: 0.15-0.6；stretch: 0.08-0.2；glitter: 0-0.3；tags: 3-4 个中文短标签；note: 一句中文导演手记（≤30字）。',
].join('');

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
    const title = (typeof j.title === 'string' ? j.title : fallback.title).replace(/[<>]/g, '').slice(0, 14) || fallback.title;
    const tags = Array.isArray(j.tags) ? j.tags.filter((t): t is string => typeof t === 'string').slice(0, 4) : fallback.tags;
    const note = typeof j.note === 'string' ? j.note.replace(/[<>]/g, '').slice(0, 40) : fallback.note;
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
