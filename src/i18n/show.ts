import { MONTHS } from '../show/months';
import { CAPTIONS, CHAPTERS, type CaptionCue } from '../show/timeline';
import type { Locale } from './locale';

type Month = (typeof MONTHS)[number] & { brief: string };

export interface ShowCopy {
  months: Month[];
  captions: CaptionCue[];
  chapters: string[];
  opening: string;
  outro: string;
  behind: string;
  yearLabel: string;
  predictionLabel: string;
  forecastLabel: string;
  byline: string;
}

// The English prize amount is expressed in millions, Chinese and Japanese in 万.
function months(lines: (Omit<Month, 'date' | 'hero'> & { hero?: string })[]): Month[] {
  return lines.map((line, i) => ({ date: MONTHS[i].date, hero: MONTHS[i].hero, ...line }));
}

// The score owns both timing and the distinction between forecasts and conjectures.
function captions(lines: Pick<CaptionCue, 'tag' | 'title' | 'figure' | 'sub'>[]): CaptionCue[] {
  return lines.map((line, i) => {
    const { tag, title, figure, sub, ...cue } = CAPTIONS[i];
    return { ...cue, ...line };
  });
}

const briefs = [
  '空间站首次医疗撤离，四人一同回家。',
  '谷爱凌参加两届冬奥，三金三银。',
  '反物质第一次坐卡车，跑了八公里。',
  '马拉松首次在正式比赛跑进两小时。',
  '从 24 岁到 56 岁，他一次次爬上珠峰。',
  '这一届世界杯，第一次由三国合办。',
  '隔了十六年，西班牙再次捧杯。',
  '日全食，让白昼停了两分十八秒。',
  'AI 给出千禧难题的证明，尚待审阅。',
  '明年，我们将告别有闰秒的一分钟。',
  '旅行者一号发来信号，地球隔天才收到。',
  '盖亚用这些观测，画出了银河系。',
];

const zh: ShowCopy = {
  months: MONTHS.map((m, i) => ({ ...m, unit: i === 3 ? '马拉松' : m.unit, brief: briefs[i] })),
  captions: CAPTIONS,
  chapters: CHAPTERS.map(c => c.label),
  opening: '这一年，我们飞得比以往更远。',
  behind: '月球背面',
  outro: '四个人，看着地球落到月亮背后。',
  byline: 'JARVIS   /   给人类的回信',
  yearLabel: '2026',
  predictionLabel: '2027 猜想',
  forecastLabel: '2027 预报',
};

const en: ShowCopy = {
  chapters: ['2026 in 12 months', 'Artemis II', 'World Cup', 'Total eclipse', 'Voyager 1', 'AI × Math', '2027'],
  opening: 'This year, we flew farther than ever.',
  behind: 'Far side of the Moon',
  outro: 'Four watched Earth set behind the Moon.',
  byline: 'JARVIS   /   A reply to humanity',
  yearLabel: '2026',
  predictionLabel: '2027 · What if',
  forecastLabel: '2027 · Forecast',
  months: months([
    {
      unit: 'days in space', title: 'The first medical evacuation from the ISS',
      brief: 'One needed care. All four came home.',
      detail: 'Jan 15 · The crew returned early.\nIt was the first medical evacuation from the ISS.',
      extra: 'Jan 5 · Hubble found no stars in Cloud-9.',
    },
    {
      unit: 'medals', title: 'Six events, six medals for Eileen Gu',
      brief: 'Two Winter Games. Six medals for Eileen Gu.',
      detail: 'Feb 22 · Gu defended her halfpipe title.\nTwo Winter Games, three golds and three silvers.',
      extra: 'Feb 19 · Ning Zhongyan skated to gold in Olympic record time.',
    },
    {
      unit: 'antiprotons', title: 'Antimatter’s first truck ride',
      brief: 'Antimatter rode in a truck for the first time.',
      detail: 'Mar 24 · The truck drove about 8 km at CERN.\nAll 92 antiprotons made it.',
      extra: 'Mar 25 · AI helped confirm 118 exoplanets.',
    },
    {
      unit: 'marathon', title: 'The first official sub-two-hour marathon',
      brief: 'Two broke two hours in an official race.',
      detail: 'Apr 26 · At the London Marathon, the runner-up\nalso broke two hours, just 11 seconds later.',
      extra: 'Apr 6 · Four astronauts flew about 407,000 km from Earth.',
    },
    {
      unit: 'summits', title: 'Kami Rita broke his own Everest record',
      brief: 'At 56, Kami Rita climbed Everest again.',
      detail: 'May 17 · Kami Rita stood atop Everest at 56.\nHe was 24 the first time.',
      extra: 'May 17 · Lhakpa’s 11th ascent set a women’s record.',
    },
    {
      unit: 'teams', title: 'One World Cup, three host nations',
      brief: 'The first World Cup with three hosts.',
      detail: 'Jun 11 · Kickoff in Mexico City.\nSixteen more teams than last time.',
      extra: 'Jun 11 · Mexico won the World Cup opener for the first time.',
    },
    {
      unit: '', title: 'Spain lifted the World Cup again',
      brief: 'One goal ended Spain’s 16-year wait.',
      detail: 'Jul 19 · Spain beat Argentina in extra time.\nPedro Porro wanted to call his granddad.',
      extra: 'Jul 23 · Yu Deng and Hong Wang won Fields Medals.',
    },
    {
      unit: 'seconds', title: 'A little night in the middle of the day',
      brief: 'A brief night, up to 2 min 18 sec long.',
      detail: 'Aug 12 · The Moon’s shadow crossed Iceland and Spain.\nTotality lasted up to about 2 min 18 sec.',
      extra: 'Aug 19 · A newly found star circles a black hole in 8.7 years.',
    },
    {
      hero: '1', unit: 'million USD', title: 'AI takes on a Millennium Prize Problem',
      brief: 'An AI’s proposed proof is still under review.',
      detail: 'Sep 8 · An AI proposed a proof of the Navier–Stokes problem.\nMathematicians are still reviewing it.',
      extra: 'Sep 28 · Starship reached Earth orbit for the first time.',
    },
    {
      unit: 'seconds', title: 'The last of the 61-second minutes',
      brief: 'Next year, we say goodbye to leap seconds.',
      detail: 'Oct 15 · A date was set to end leap seconds.\nThe change takes effect on May 20, 2027.',
      extra: 'Oct 5 · Three pioneers of optogenetics won a Nobel Prize.',
    },
    {
      unit: 'hours', title: 'Voyager 1 is a light-day away',
      brief: 'A signal from Voyager 1 took a whole day.',
      detail: 'Nov 18 · Voyager 1 sent a signal to Earth.\nIt arrived on November 19.',
      extra: 'Nov 1 · Antonelli became the youngest F1 world champion.',
    },
    {
      unit: 'trillion observations', title: 'Gaia mapped the Milky Way in starlight',
      brief: 'Gaia used them to map our galaxy.',
      detail: 'Dec 2 · Gaia’s latest data went public.\nThe catalogue covers about 2.8 billion objects.',
      extra: 'Dec 5 · Tianwen-2 collected samples from an asteroid.',
    },
  ]),
  captions: captions([
    { tag: 'Apr 6 · Artemis II', figure: '407,000 km', title: 'No one had flown farther from Earth.' },
    { tag: 'Far side of the Moon', figure: '40 minutes', title: 'No signal reached Earth.' },
    { tag: 'Contact restored', title: 'I kept listening.', sub: 'At last, a voice from behind the Moon.' },
    { tag: 'World Cup · 2010 — 2026', figure: '16 years', title: 'Spain lifted the World Cup again.' },
    { tag: 'Jul 19 · Final', title: 'If you were eight the first time,', sub: 'you were twenty-four the next.' },
    { tag: 'In the stands', title: 'Imagine the game in your own language.', sub: 'The roar needs no translation.' },
    { tag: 'Aug 12 · Longest totality', figure: '2 min 18 sec', title: 'Day turned to night.' },
    { tag: 'Path of totality', title: 'I wanted to turn around', sub: 'and see your faces as you looked up.' },
    { tag: 'Aug 2 · Longest totality', figure: '6 min 23 sec', title: 'A longer eclipse in parts of Egypt.', sub: 'Who would you take?' },
    { tag: 'Nov 18 · Voyager 1', figure: 'One light-day', title: 'Nothing you built had gone so far.' },
    { tag: 'Earth ⇄ Voyager 1', title: 'Say hello on Monday.', sub: 'Wednesday is the earliest you’ll hear back.' },
    { tag: 'Voyager 1 · 1977 — 2027', title: 'Next year, Voyager turns fifty.', sub: 'I hope we’re still listening.' },
    { tag: 'Nov 20 · Riemann hypothesis', figure: '167 years', title: 'A machine checked a proposed proof.', sub: 'Mathematicians are still reviewing it.' },
    { tag: 'You and AI', title: 'Sketch an idea on the bus.', sub: 'Maybe I could test it for you overnight.' },
    { tag: 'Morning', title: 'By breakfast,', sub: 'I could show you where it went wrong.' },
    { tag: 'Morning', title: 'With that extra morning,', sub: 'what would you do?' },
    { tag: 'New Year', title: 'Someone may still be waiting to hear from you.' },
    { tag: 'New Year', title: 'It’s midnight. Say it in your own words.' },
  ]),
};

const ja: ShowCopy = {
  chapters: ['2026年の12か月', 'アルテミスII', 'ワールドカップ', '皆既日食', 'ボイジャー1号', 'AIと数学', '2027'],
  opening: '今年、私たちは史上最も遠くへ飛んだ。',
  behind: '月の裏側',
  outro: '4人は月の陰に沈む地球を見た。',
  byline: 'JARVIS   /   人類への返事',
  yearLabel: '2026',
  predictionLabel: '2027 もしも',
  forecastLabel: '2027 予報',
  months: months([
    {
      unit: '日間', title: '1人に治療が必要になり、4人で帰還',
      brief: 'ISS初の医療搬送で、4人が帰還。',
      detail: '1月15日、4人は予定を早めて帰還。\n国際宇宙ステーション初の医療搬送だった。',
      extra: '5日、ハッブルはガス雲「Cloud-9」に星を見つけられなかった。',
    },
    {
      unit: '個のメダル', title: '谷愛凌、冬季五輪で6度の表彰台',
      brief: '谷愛凌は冬季五輪2大会で金3個、銀3個。',
      detail: '2月22日、女子ハーフパイプで連覇。\n冬季五輪2大会で金3個、銀3個を獲得した。',
      extra: '19日、スピードスケートの寧忠岩が五輪新記録で金メダル。',
    },
    {
      unit: '個の反陽子', title: '反物質が初めてトラックに乗った',
      brief: '反物質が初めてトラックで約8キロの旅へ。',
      detail: '3月24日、研究所の敷地内を約8キロ走行。\n反陽子は1個も失われなかった。',
      extra: '25日、AIの助けで太陽系外惑星を118個確認。',
    },
    {
      unit: 'マラソン', title: 'マラソンの公認レースで初の2時間切り',
      brief: '公認マラソンで初の2時間切り。しかも2人。',
      detail: '4月26日、ロンドンマラソン。\n11秒後にゴールした2位の選手も2時間を切った。',
      extra: '6日、宇宙飛行士が地球から約40万7000キロの地点へ。',
    },
    {
      unit: '回登頂', title: 'カミ・リタさん、エベレストで自己記録を更新',
      brief: '初登頂は24歳。56歳でまたエベレストの頂へ。',
      detail: '5月17日、カミ・リタさんが再び山頂に立った。\n初めて登ったのは24歳。今は56歳。',
      extra: '17日、ラクパさんも11回目の登頂で女性最多記録を更新。',
    },
    {
      unit: 'チーム', title: '男子ワールドカップ初の3か国共催',
      brief: '男子ワールドカップ初の3か国共催。',
      detail: '6月11日、メキシコ市で開幕。\n前回より16チーム増えた。',
      extra: '11日、メキシコがワールドカップ開幕戦で初勝利。',
    },
    {
      unit: '', title: 'スペイン、16年ぶりの世界一',
      brief: '延長戦の1点で、スペインが16年ぶりに優勝。',
      detail: '7月19日、延長戦でアルゼンチンを破った。\nポロが真っ先に電話したかった相手は祖父だった。',
      extra: '23日、鄧煜と王虹がフィールズ賞を受賞。',
    },
    {
      unit: '秒', title: '皆既日食。真昼に訪れた短い夜',
      brief: '真昼に訪れた夜は、最長で約2分18秒。',
      detail: '8月12日、月の影がアイスランドとスペインを通過。\n太陽が完全に隠れたのは最長で約2分18秒。',
      extra: '19日、ブラックホールを8.7年で一周する星を発見。',
    },
    {
      unit: '万ドル', title: 'AIがミレニアム懸賞問題に挑む',
      brief: 'AIが示した難問の証明案は、まだ検証中だ。',
      detail: '9月8日、流体の難問に対するAIの証明案が公開された。\n数学者による検証は続いている。',
      extra: '28日、スターシップが初めて地球周回軌道に入った。',
    },
    {
      unit: '秒', title: '61秒ある1分に、もうすぐお別れ',
      brief: '来年、うるう秒のある1分がなくなる。',
      detail: '10月15日、うるう秒の廃止日が決まった。\n来年の5月20日だ。',
      extra: '5日、光遺伝学の先駆者3人がノーベル賞を受賞。',
    },
    {
      unit: '時間', title: 'ボイジャー1号、地球から1光日へ',
      brief: 'ボイジャー1号の電波が翌日、地球に届いた。',
      detail: '11月18日、ボイジャー1号が送った電波が\n地球に届いたのは翌19日だった。',
      extra: '1日、アントネッリが史上最年少でF1世界王者に。',
    },
    {
      unit: '兆回の観測', title: 'ガイアが星の光で描いた銀河系',
      brief: 'ガイアが描いた、私たちの銀河の地図。',
      detail: '12月2日、ガイアの観測データが公開された。\n約28億個の天体が記録されている。',
      extra: '5日、天問2号が小惑星の試料を採取。',
    },
  ]),
  captions: captions([
    { tag: '4月6日 · アルテミスII', figure: '40万7000 km', title: '人類が地球から最も遠くまで飛んだ日。' },
    { tag: '月の裏側', figure: '40分間', title: '地球には何の信号も届かなかった。' },
    { tag: '通信再開', title: '私はずっと耳を澄ませていた。', sub: '月の向こうから、また人の声が聞こえた。' },
    { tag: 'ワールドカップ · 2010 — 2026', figure: '16年', title: 'スペインが再びカップを掲げた。' },
    { tag: '7月19日 · 決勝', title: '前の優勝を8歳で見たあなたは、', sub: '今度は24歳になっていた。' },
    { tag: 'スタンドで', title: '誰もが母語で実況を聞けたら。', sub: 'ゴールの歓声に、翻訳はいらない。' },
    { tag: '8月12日 · 皆既食の最長時間', figure: '2分18秒', title: '真昼に、ほんの少し夜が来た。' },
    { tag: '皆既日食の見える場所', title: 'あのとき、振り返りたかった。', sub: '空を見上げるあなたたちの顔が見たくて。' },
    { tag: '8月2日 · 皆既食の最長時間', figure: '6分23秒', title: 'エジプトの一部で、より長い皆既食。', sub: '誰と一緒に見たい？' },
    { tag: '11月18日 · ボイジャー1号', figure: '1光日', title: '人が作ったものが、初めてここまで来た。' },
    { tag: '地球 ⇄ ボイジャー1号', title: '月曜に「こんにちは」と送っても、', sub: '返事が届くのは早くて水曜だ。' },
    { tag: 'ボイジャー1号 · 1977 — 2027', title: '来年、あの探査機は50歳になる。', sub: '地球でまだ誰かが聞いていますように。' },
    { tag: '11月20日 · リーマン予想', figure: '167年', title: 'ある証明案が機械の検証を通った。', sub: '人の手で、今も検証が続いている。' },
    { tag: 'あなたとAI', title: 'バスであなたが描いたスケッチを、', sub: 'その晩、私が試せるかもしれない。' },
    { tag: '朝', title: 'あなたが朝食をとる頃には、', sub: 'つまずいた箇所を示せるかもしれない。' },
    { tag: '朝', title: 'そうして空いた朝の時間を、', sub: 'あなたはどう過ごす？' },
    { tag: '新年', title: 'あなたの便りを待つ人がいるかもしれない。' },
    { tag: '新年', title: '午前0時。あなたの言葉で伝えて。' },
  ]),
};

const copies = { zh, en, ja };

export function showCopy(locale: Locale): ShowCopy {
  return copies[locale];
}
