import { afterEach, describe, expect, it, vi } from 'vitest';

const prompts = {
  en: ['Golden willow, falling slowly', 'A rose heart for someone I miss', 'Ice-blue double helix', 'Light up the whole sky', 'For a friend far away'],
  ja: ['ゆっくり降る金色の柳', '会いたい人にバラ色のハート', 'ふたりのような水色の二重らせん', '夜空いっぱいの大きな花火', '遠くの人にも見えるかな'],
};

async function openEdition(lang: keyof typeof prompts) {
  vi.stubGlobal('location', { href: 'https://example.test/' + lang + '.html' });
  return import('../src/ai/director');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('multilingual firework director', () => {
  for (const lang of ['en', 'ja'] as const) {
    it(lang + ' interprets the five suggested prompts locally, with localized results', async () => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      const { directLocal, directSmart } = await openEdition(lang);
      const results = await Promise.all(prompts[lang].map(directSmart));
      const [willow, heart, helix, sky, friend] = results;
      expect(results.map(r => r.def.kind)).toEqual(['willow', 'heart', 'doubleHelix', 'chrysanthemum', 'willow']);
      expect(willow.def.colors).toContain('#FFC470');
      expect(willow.def.life).toBeGreaterThan(directLocal('willow').def.life!);
      expect(heart.def.colors).toContain('#FF6F91');
      expect(helix.def.colors).toContain('#8FD0FF');
      expect(sky.def.count).toBeGreaterThan(directLocal('chrysanthemum').def.count!);
      expect(friend.def.soundSize).toBeLessThan(sky.def.soundSize!);
      expect(fetch).not.toHaveBeenCalled();
      results.forEach((r, i) => {
        expect(r).toEqual(directLocal(prompts[lang][i]));
        expect(r.source).toBe('local');
        expect(r.tags).toHaveLength(4);
        for (const text of [r.title, r.note, ...r.tags]) {
          expect(text).toMatch(lang === 'ja' ? /[ぁ-んァ-ヶ一-龯]/u : /^[^ぁ-んァ-ヶ一-龯]+$/u);
        }
      });
    });

    it(lang + ' requests the edition language only on opt-in and falls back locally', async () => {
      const storage = { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn() };
      vi.stubGlobal('window', { setTimeout, clearTimeout, localStorage: storage });
      const fetch = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 }));
      vi.stubGlobal('fetch', fetch);
      const { directLocal, directSmart, saveLLMConfig, loadLLMConfig } = await openEdition(lang);
      const prompt = prompts[lang][2];
      expect(loadLLMConfig()).toBeNull();
      saveLLMConfig({ baseUrl: 'https://example.test/', model: 'example', apiKey: '' });
      expect(await directSmart(prompt)).toEqual(directLocal(prompt));
      const [url, options] = fetch.mock.calls[0];
      expect(url).toBe('https://example.test/chat/completions');
      const { messages } = JSON.parse(options.body);
      expect(messages).toHaveLength(2);
      expect(messages[0].content).toContain(lang === 'ja' ? 'Japanese' : 'English');
      expect(messages[1]).toEqual({ role: 'user', content: prompt });
      saveLLMConfig(null);
      await directSmart(prompt);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(storage.getItem).not.toHaveBeenCalled();
      expect(storage.setItem).not.toHaveBeenCalled();
    });
  }

  it('recognizes both scripts and keeps an explicit color through intensity changes', async () => {
    const { directLocal } = await openEdition('ja');
    for (const [english, japanese, kind] of [
      ['peony', '牡丹', 'peony'], ['willow', 'しだれ柳', 'willow'],
      ['ring', '指輪', 'ring'], ['butterflies', 'チョウ', 'butterfly'],
      ['Saturn’s rings', '土星の輪', 'saturn'], ['spiral', '渦巻き', 'spiral'],
      ['star', '星形', 'star'], ['palm', 'ヤシ', 'palm'],
      ['crossette', 'クロセット', 'crossette'], ['double-helix', '二重螺旋', 'doubleHelix'],
    ]) {
      for (const prompt of [english, japanese]) expect(directLocal(prompt).def.kind).toBe(kind);
    }
    expect(directLocal('A giant ICE‑BLUE star').def.colors).toContain('#8FD0FF');
    expect(directLocal('青い星の花火を盛大に').def.colors).toContain('#8FD0FF');
    expect(directLocal('七色の蝶').def.colors).toHaveLength(3);
    expect(directLocal('緑のハート').def.colors).toContain('#74F2B8');
    expect(directLocal('Purple butterflies').def.colors).toContain('#C7A6FF');
  });

  it('keeps an English title intact and fills missing labels from the local result', async () => {
    const title = 'Two Stars Over the Harbour';
    const note = 'The blue sparks turn to silver as they fall.';
    const reply = JSON.stringify({ title, note, kind: 'star', tags: [] });
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: reply } }] })));
    const { directWithLLM, directLocal } = await openEdition('en');
    const prompt = 'Blue star';
    const result = await directWithLLM(prompt, { baseUrl: 'https://example.test', model: 'example', apiKey: '' });
    expect(result).toMatchObject({ source: 'llm', title, note, tags: directLocal(prompt).tags });
  });
});
