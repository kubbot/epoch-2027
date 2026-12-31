import type { ShellKind } from './fireworks';
import { YEAR_WEEKS } from './year2026';

type Mood = 'quiet' | 'wonder' | 'joy' | 'hope';

// Short cuts for the 1.28 s edit. Hold to read the full event and the second
// story from YEAR_WEEKS, with the same qualifications as the calendar.
// A quiet week gets falling light and no launch, salute or haptics.
type Cut = [title: string, mood: Mood, shell?: ShellKind];
const cuts: Cut[] = [
  ['EAST 突破等离子体密度极限', 'wonder', 'saturn'],
  ['NASA 决定让 Crew-11 提前返航', 'wonder', 'palm'],
  ['“能人”骨架，补上演化一环', 'wonder'],
  ['美国退出世卫组织', 'quiet'],
  ['印度与欧盟达成自贸协定', 'hope'],
  ['米兰冬奥会开幕', 'joy'],
  ['核酶，第一次自我复制', 'wonder', 'doubleHelix'],
  ['新德里共议 AI 治理', 'hope'],
  ['美以空袭伊朗', 'quiet'],
  ['印度第三次捧起 T20 世界杯', 'joy'],
  ['全球变暖在加速', 'quiet'],
  ['图灵奖致敬量子信息先驱', 'joy'],
  ['反物质第一次上公路', 'wonder', 'doubleHelix'],

  ['阿耳忒弥斯 II，向月球出发', 'hope'],
  ['飞越月背，远至 40.7 万公里', 'wonder'],
  ['大西洋环流或将减弱', 'quiet'],
  ['马拉松，跑进两小时！', 'joy'],
  ['阿联酋宣布退出欧佩克', 'quiet'],
  ['月球地下再现冰的证据', 'wonder', 'saturn'],
  ['埃博拉疫情拉响全球警报', 'quiet'],
  ['热浪席卷欧洲', 'quiet'],
  ['胰腺癌口服新药带来希望', 'hope', 'butterfly'],
  ['AI 设计的疫苗进入人体试验', 'hope', 'doubleHelix'],
  ['世界杯开幕，首次 48 队', 'joy'],
  ['美伊签署备忘录', 'hope'],
  ['英国首相斯塔默宣布辞职', 'quiet'],

  ['非生命分子组成“人造细胞”', 'wonder'],
  ['俄奥委会禁令解除', 'hope'],
  ['世界杯决赛，西班牙加时胜阿根廷', 'joy'],
  ['欧洲山火，30 万人撤离', 'quiet'],
  ['日本熊本 7.1 级地震', 'quiet'],
  ['首个 mRNA 流感疫苗获批', 'hope', 'doubleHelix'],
  ['欧洲再见日全食', 'wonder'],
  ['银河系中心，S301 绕黑洞飞驰', 'wonder', 'saturn'],
  ['尼泊尔与西藏边境滑坡洪水', 'quiet'],
  ['GPT-6 Astra 开始推送', 'wonder'],
  ['流体难题，AI 证明待核', 'wonder', 'doubleHelix'],
  ['爱知·名古屋亚运会开幕', 'joy'],
  ['摩洛哥选出首位女总理', 'hope', 'palm'],

  ['星舰首次入轨', 'wonder'],
  ['诺奖致敬光遗传学先驱', 'joy', 'doubleHelix'],
  ['闰秒将告别 UTC', 'wonder', 'ring'],
  ['巴西大选，卢拉连任', 'wonder'],
  ['最年轻的 F1 世界冠军诞生', 'joy'],
  ['美国中期选举，民主党赢得两院', 'wonder'],
  ['机械臂接住星舰飞船', 'wonder'],
  ['旅行者 1 号飞越一光日', 'wonder'],
  ['住房危机改写西班牙大选', 'quiet'],
  ['天问二号采到小行星样品', 'wonder', 'saturn'],
  ['纳维·皮莱获诺贝尔和平奖', 'hope', 'butterfly'],
  ['印欧签署自贸协定', 'hope'],
  ['现存最早帛书回到中国', 'hope', 'butterfly'],
  ['再见了，2026', 'hope', 'heart'],
];

export const weekPortraits = YEAR_WEEKS.map(({ week, shell, headline }) => {
  const [title, mood, shape] = cuts[week - 1];
  // The Ax-4 launch predates this calendar. Avoid implying that either
  // mathematical claim has been verified in the full reading views.
  const detail = week === 2 ? '1 月 8 日 NASA 宣布 Crew-11 将提前返航\n回望 · 公理 4 号于 2025-06-25 发射，印度宇航员首登国际空间站'
    : week === 14 ? '阿耳忒弥斯 II 发射，时隔 54 年人类再度飞向月球'
    : week === 37 ? 'AI 提出纳维–斯托克斯证明，证明待核'
    : week === 47 ? '旅行者 1 号飞越一光日 · 黎曼猜想证明公布，待学界审阅'
    : headline;
  const score = week === 17 ? '1:59:30' : week === 24 ? '48' : week === 29 ? '1–0' : '';
  return { title, detail, score, mood, shell: shape ?? shell };
});

// Four groups of 13, with one empty position on each axis. The extra
// (53rd) week closes the circle at midnight, from which the first departed.
export function weekAngle(index: number): number {
  return (index + 1 + Math.min(3, Math.floor(index / 13))) * Math.PI / 28;
}
