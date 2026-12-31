import { YEAR_CATS, YEAR_MONTH_LABELS, YEAR_WEEKS, type YearCategory } from '../show/year2026';

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const CATEGORIES_JA: Record<YearCategory, string> = {
  space: '宇宙', science: '科学', ai: 'AI', earth: '地球',
  world: '国際', sport: 'スポーツ', culture: '文化', health: '健康',
};

// The keys match the ISO week numbers in docs/calendar-sources.md.
// Date ranges, month groupings and category assignments come from YEAR_WEEKS.
type Lines = [detail: string, also: string];
const TRANSLATIONS: Record<number, { en: Lines; ja: Lines }> = {
  1: {
    en: ['Plasma density at EAST exceeds the usual limit', 'Bulgaria adopts the euro, becoming the eurozone’s 21st member'],
    ja: ['実験装置EASTでプラズマ密度が従来の上限を超える', 'ブルガリアがユーロを導入し、ユーロ圏の21番目の加盟国に'],
  },
  2: {
    en: ['On January 8, NASA announces an early return for Crew-11', 'Hubble finds no stars in the gas cloud Cloud-9'],
    ja: ['1月8日、NASAがクルー11の帰還を早めると発表', 'ハッブル宇宙望遠鏡が観測したガス雲「Cloud-9」に恒星は見つからず'],
  },
  3: {
    en: ['Researchers describe a Homo habilis skeleton found in Kenya', 'A climate report ranks 2025 as the third-hottest year on record'],
    ja: ['ケニアで出土したホモ・ハビリスの骨格の詳細が明らかに', '気候報告によると、2025年の世界の平均気温は観測史上3番目の高さ'],
  },
  4: {
    en: ['The US says it has completed its withdrawal from the WHO', 'The theme of the Davos meeting is “A Spirit of Dialogue”'],
    ja: ['米政府が世界保健機関（WHO）からの脱退手続き完了を発表', 'ダボス会議のテーマは「対話の精神」'],
  },
  5: {
    en: ['India and the EU conclude free trade talks', 'A study shows how AlphaGenome predicts the effects of genetic variants'],
    ja: ['インドとEUの自由貿易協定交渉が妥結', '遺伝子の変異が及ぼす影響をAlphaGenomeで予測する研究が発表される'],
  },
  6: {
    en: ['The Milano Cortina Winter Olympics open', 'New START, the US–Russia nuclear arms treaty, expires'],
    ja: ['ミラノ・コルティナ冬季五輪が開幕', '米ロの新戦略兵器削減条約（新START）が失効'],
  },
  7: {
    en: ['Researchers find that a short RNA molecule can copy its own sequence', 'The 62nd Munich Security Conference opens'],
    ja: ['短いRNA分子が自身の塩基配列をコピーできると判明', '第62回ミュンヘン安全保障会議が開幕'],
  },
  8: {
    en: ['New Delhi hosts the India AI Impact Summit', 'The Milano Cortina Winter Olympics close in Verona'],
    ja: ['ニューデリーでインドAIインパクトサミットを開催', 'ミラノ・コルティナ冬季五輪がベローナで閉幕'],
  },
  9: {
    en: ['The US and Israel launch a joint military operation against Iran', 'Iran strikes back as the UN secretary-general calls for a ceasefire'],
    ja: ['米国とイスラエルがイランへの共同軍事作戦を開始', 'イランが反撃し、国連事務総長が停戦を呼びかける'],
  },
  10: {
    en: ['India wins its third Men’s T20 Cricket World Cup', 'The Milano Cortina Winter Paralympics open'],
    ja: ['インドが男子クリケットT20ワールドカップで3度目の優勝', 'ミラノ・コルティナ冬季パラリンピックが開幕'],
  },
  11: {
    en: ['A climate report ranks February as the fifth warmest on record globally', 'Unusually heavy rain brings floods to parts of western Europe'],
    ja: ['2月の世界の平均気温は同月として観測史上5番目の高さ', '西欧各地で異例の大雨による洪水が発生'],
  },
  12: {
    en: ['Two pioneers of quantum information science win the 2025 Turing Award', 'CERN announces the discovery of a new baryon with two charm quarks'],
    ja: ['量子情報科学の先駆者2人に2025年のチューリング賞', 'CERNがチャームクォークを2個含む新たなバリオンの発見を発表'],
  },
  13: {
    en: ['CERN transports antiprotons by truck across its campus', 'A University of Warwick team confirms 118 exoplanets'],
    ja: ['欧州原子核研究機構（CERN）が構内で反陽子をトラック輸送', 'ウォーリック大学の研究チームが系外惑星118個を確認'],
  },
  14: {
    en: ['Artemis II sends astronauts toward the Moon for the first time in over 50 years', 'Rubin Observatory reports more than 11,000 newly discovered asteroids'],
    ja: ['アルテミスIIが打ち上げられ、半世紀以上を経て人類が再び月へ向かう', 'ルービン天文台が新たに発見した小惑星1万1000個以上を公表'],
  },
  15: {
    en: ['The crew flies past the far side of the Moon, about 407,000 km from Earth', 'Radio contact goes silent for about 40 minutes as planned'],
    ja: ['宇宙船が月の裏側を通過し、地球から約40万7000キロの地点に到達', '予定どおり約40分間、無線通信が途絶える'],
  },
  16: {
    en: ['A study suggests Atlantic overturning circulation could weaken by about half by 2100', 'The estimate assumes a moderate emissions scenario'],
    ja: ['今世紀末までに大西洋南北鉛直循環が半分ほどに弱まる可能性', '温室効果ガスの排出量を中程度と想定した研究の試算'],
  },
  17: {
    en: ['Sawe wins in London with the first sub-two-hour marathon in official competition', 'The winner clocks 1:59:30 and the runner-up 1:59:41'],
    ja: ['サウェがロンドンで優勝。マラソンの公式レースで初の2時間切り', '優勝タイムは1時間59分30秒、2位は1時間59分41秒'],
  },
  18: {
    en: ['The UAE announces its withdrawal from OPEC and OPEC+', 'The decision takes effect on May 1'],
    ja: ['アラブ首長国連邦がOPECとOPECプラスからの脱退を発表', '脱退は5月1日付で発効'],
  },
  19: {
    en: ['Radar data from Chandrayaan-2 offer new evidence of ice beneath the Moon’s surface', 'The clues come from permanently shadowed craters near the lunar poles'],
    ja: ['チャンドラヤーン2号のレーダー観測で月の地下に氷の新たな手がかり', '月の極地で太陽光が届かないクレーターから得られたデータ'],
  },
  20: {
    en: ['Ebola breaks out in the Democratic Republic of the Congo and Uganda', 'The WHO declares a public health emergency of international concern'],
    ja: ['コンゴ民主共和国とウガンダでエボラ出血熱が流行', 'WHOが「国際的に懸念される公衆衛生上の緊急事態」を宣言'],
  },
  21: {
    en: ['An unusual May heat wave hits western Europe', 'Several weather stations record new temperature highs'],
    ja: ['西欧各地を5月としては異例の熱波が襲う', '複数の観測地点で最高気温の記録を更新'],
  },
  22: {
    en: ['Researchers report results of a second-line treatment trial for metastatic pancreatic cancer', 'Median overall survival was longer with the new oral drug than with chemotherapy'],
    ja: ['転移性膵がんの二次治療を調べた臨床試験の結果が公表される', '新しい経口薬を使った群の全生存期間の中央値が化学療法群を上回った'],
  },
  23: {
    en: ['A UK team reports trial results for a coronavirus vaccine designed with AI', 'Researchers observed an immune response in a trial with 39 healthy volunteers'],
    ja: ['英国の研究チームがAIを設計に使ったコロナウイルスワクチンの試験結果を公表', '健康なボランティア39人が参加した試験で免疫反応を確認'],
  },
  24: {
    en: ['The World Cup opens in Mexico, Canada and the US with a record 48 teams', 'Mexico beats South Africa 2–0 in the opening match'],
    ja: ['米国・カナダ・メキシコ共催のサッカーW杯が開幕。初の48チーム制', '開幕戦でメキシコが南アフリカに2–0で勝利'],
  },
  25: {
    en: ['The US and Iran sign a memorandum of understanding', 'Iranian media publish photos of the document bearing both signatures'],
    ja: ['米国とイランが覚書に署名', 'イランのメディアが双方の署名入り文書の写真を公開'],
  },
  26: {
    en: ['UK Prime Minister Keir Starmer announces his resignation', 'Two powerful earthquakes strike Venezuela just 39 seconds apart'],
    ja: ['英国のスターマー首相が辞任を表明', 'ベネズエラでわずか39秒の間に強い地震が2回発生'],
  },
  27: {
    en: ['Researchers film an artificial cell called SpudCell dividing', 'Under the microscope, one oval cell splits into two'],
    ja: ['研究者が人工細胞「SpudCell」の分裂を撮影', '顕微鏡の下で、楕円形の細胞が2つに分かれる'],
  },
  28: {
    en: ['The IOC temporarily lifts the Russian Olympic Committee’s suspension', 'The suspension had been in place since October 2023'],
    ja: ['IOCがロシア・オリンピック委員会の資格停止処分を一時解除', '処分は2023年10月から続いていた'],
  },
  29: {
    en: ['Spain beats Argentina 1–0 in extra time in the World Cup final', 'It is Spain’s second men’s World Cup title'],
    ja: ['サッカーW杯決勝、スペインが延長戦でアルゼンチンに1–0で勝利', 'スペイン男子代表が2度目の優勝を果たす'],
  },
  30: {
    en: ['Two wildfires sweep through pine forests in southwestern France', 'Britain’s new prime minister, Andy Burnham, delivers his first address'],
    ja: ['フランス南西部の2件の山火事が広大な松林に燃え広がる', '英国のバーナム新首相が就任演説を行う'],
  },
  31: {
    en: ['A quake hits Kumamoto, Japan. The weather agency initially puts it at magnitude 7.1', 'Saudi Arabia and 13 other countries back plans for a Red Sea maritime defense alliance'],
    ja: ['熊本で強い地震。気象庁の速報値はマグニチュード7.1', 'サウジアラビアなど14か国が紅海の海上防衛同盟の設立構想を支持'],
  },
  32: {
    en: ['The US approves an mRNA flu vaccine', 'The approval covers people aged 50 and older'],
    ja: ['米国がmRNAインフルエンザワクチンを承認', '接種の対象は50歳以上'],
  },
  33: {
    en: ['A total solar eclipse sweeps across western Iceland and northern Spain', 'Totality lasts up to about 2 minutes and 18 seconds'],
    ja: ['皆既日食の帯がアイスランド西部とスペイン北部を通過', '太陽が完全に隠れた時間は最長で約2分18秒'],
  },
  34: {
    en: ['Astronomers discover the star S301 at the center of the Milky Way', 'It orbits the central black hole in just 8.7 years'],
    ja: ['天の川銀河の中心で恒星S301を発見', '中心のブラックホールをわずか8.7年で一周する'],
  },
  35: {
    en: ['A rock and ice avalanche in Tibet sends floodwaters into a valley in northern Nepal', 'The flood washes away homes and roads along the river'],
    ja: ['チベットで氷と岩が崩落し、ネパール北部の谷に洪水が押し寄せる', '川沿いの住宅や道路が流された'],
  },
  36: {
    en: ['OpenAI releases GPT-6 Astra', 'The UN General Assembly adopts a resolution calling for maps that show continents to scale'],
    ja: ['OpenAIがGPT-6 Astraを公開', '国連総会が各大陸の面積比を正確に示す地図の使用を求める決議を採択'],
  },
  37: {
    en: ['Researchers publish an AI-proposed proof for Navier–Stokes, still awaiting review', 'The Clay Mathematics Institute responds to the announcement'],
    ja: ['ナビエ・ストークス方程式を巡るAIの証明案を研究者が公開。検証は続く', 'クレイ数学研究所が発表を受けて声明を出す'],
  },
  38: {
    en: ['The 20th Asian Games open in Nagoya, Aichi Prefecture, Japan', 'Mizuho Stadium hosts the opening ceremony'],
    ja: ['愛知県名古屋市で第20回アジア競技大会が開幕', '開会式の会場は瑞穂陸上競技場'],
  },
  39: {
    en: ['The 81st UN General Assembly opens its general debate', 'The assembly recommends a 15-minute limit for each speech'],
    ja: ['第81回国連総会で一般討論演説が始まる', '各国に演説を15分以内に収めるよう呼びかける'],
  },
  40: {
    en: ['Starship reaches Earth orbit for the first time and deploys 26 Starlink satellites', 'The mission ends early after about three hours in orbit'],
    ja: ['スターシップが初めて地球周回軌道に入り、スターリンク衛星26基を放出', '軌道上を約3時間飛行した後、予定を早めてミッションを終了'],
  },
  41: {
    en: ['Three optogenetics pioneers win the Nobel Prize in Physiology or Medicine', 'The physics prize honors work at the IceCube Neutrino Observatory'],
    ja: ['光遺伝学の先駆者3人にノーベル生理学・医学賞', '物理学賞はニュートリノ観測施設アイスキューブでの研究に'],
  },
  42: {
    en: ['The General Conference on Weights and Measures votes to make UTC continuous', 'The change is set to take effect on May 20, 2027'],
    ja: ['国際度量衡総会が協定世界時（UTC）のうるう秒廃止を決定', '新しい仕組みは2027年5月20日に発効する予定'],
  },
  43: {
    en: ['Lula wins reelection in Brazil’s presidential runoff', 'Brazil’s Superior Electoral Court announces the results'],
    ja: ['ブラジル大統領選の決選投票でルラ氏が再選', 'ブラジルの高等選挙裁判所が投票結果を発表'],
  },
  44: {
    en: ['At 20, Antonelli becomes the youngest F1 world champion', 'Third place at the Mexico City Grand Prix seals his title'],
    ja: ['20歳のアントネッリがF1史上最年少の世界王者に', 'メキシコシティGPで3位に入り、年間王者の座を決めた'],
  },
  45: {
    en: ['AP projects Democrats will win both houses of Congress in the US midterms', 'New Zealand holds a parliamentary election'],
    ja: ['米中間選挙で民主党が上下両院の過半数を獲得する見通しとAP通信が報道', 'ニュージーランドで議会選挙が行われる'],
  },
  46: {
    en: ['Launch tower arms catch Starship’s upper stage for the first time', 'The booster makes a controlled splashdown in the Gulf of Mexico on the same flight'],
    ja: ['発射塔のアームがスターシップの第2段を初めてキャッチ', '同じ試験飛行でブースターは制御下でメキシコ湾に着水'],
  },
  47: {
    en: ['Voyager 1 is a light-day from Earth. Its signal takes a full 24 hours to reach us', 'A proposed proof of the Riemann hypothesis awaits review'],
    ja: ['ボイジャー1号が地球から1光日の距離に到達。信号は丸24時間かけて届く', 'リーマン予想の証明が公表され、専門家の検証を待つ'],
  },
  48: {
    en: ['Spain’s People’s Party wins the most seats in the lower house', 'Election-night figures from broadcaster RTVE put it short of an outright majority'],
    ja: ['スペイン総選挙で国民党が下院の第1党に', 'スペイン公共放送RTVEの当夜の集計では単独過半数に届かず'],
  },
  49: {
    en: ['Tianwen-2 collects samples from asteroid 2016 HO3', 'Gaia’s fourth data release includes about 1.5 trillion observations'],
    ja: ['天問2号が小惑星2016 HO3の試料採取に成功', 'ガイアの第4次データ公開には約1兆5000億回の観測結果を収録'],
  },
  50: {
    en: ['Oslo hosts the Nobel Peace Prize ceremony', 'This year’s laureate is Navi Pillay'],
    ja: ['オスロでノーベル平和賞の授賞式', '今年の受賞者はナビ・ピレイ氏'],
  },
  51: {
    en: ['India and the EU sign a free trade agreement in Brussels', 'Talks concluded in January. The agreement covers about two billion people'],
    ja: ['インドとEUがブリュッセルで自由貿易協定に署名', '交渉は1月に妥結。協定の対象は約20億人に及ぶ'],
  },
  52: {
    en: ['China reports the return of the first scroll of the Warring States-era Zidanku silk manuscript', 'The other two returned in May 2025. All three are together again'],
    ja: ['中国国家文物局が戦国時代の「子弾庫帛書」第1巻の中国への返還を発表', '残る2巻は2025年5月に戻っており、これで全3巻がそろった'],
  },
  53: {
    en: ['Time zones around the world welcome 2027 in turn', 'Kiritimati is among the first places to greet the new year'],
    ja: ['世界の各地で時差に沿って順に2027年を迎える', 'キリバスのクリスマス島は世界で最も早く新年を迎える島の一つ'],
  },
};

export function weeklyCopy(locale: 'zh' | 'en' | 'ja', index: number) {
  const week = YEAR_WEEKS[index];
  if (!week) throw new RangeError(`Invalid week index: ${index}`);
  const { month, category } = week;
  if (locale === 'zh') {
    return {
      month: YEAR_MONTH_LABELS[month - 1],
      category: YEAR_CATS[category].label,
      detail: week.headline,
      also: week.also ?? '',
    };
  }
  const [detail, also] = TRANSLATIONS[week.week][locale];
  return {
    month: locale === 'en' ? MONTHS_EN[month - 1] : `${month}月`,
    category: locale === 'en' ? YEAR_CATS[category].en : CATEGORIES_JA[category],
    detail,
    also,
  };
}
