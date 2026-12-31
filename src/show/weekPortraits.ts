import type { ShellKind } from './fireworks';
import { YEAR_WEEKS } from './year2026';

type Mood = 'quiet' | 'wonder' | 'joy' | 'hope';

// Short cuts for the 1.28 s edit. Both reading views use YEAR_WEEKS directly.
// A quiet week gets falling light and no launch, salute or haptics.
type Cut = [title: string, mood: Mood, shell?: ShellKind];
const cuts: Cut[] = [
  ['EAST 突破常规密度上限', 'wonder', 'saturn'],
  ['Crew-11 将提前返航', 'wonder', 'palm'],
  ['肯尼亚出土的“能人”骨架', 'wonder'],
  ['美国宣布退出世卫组织', 'quiet'],
  ['印欧完成自贸谈判', 'hope'],
  ['米兰冬奥会开幕', 'joy'],
  ['一小段 RNA 能复制自身序列', 'wonder', 'doubleHelix'],
  ['新德里举行 AI 峰会', 'hope'],
  ['美以对伊朗发动军事行动', 'quiet'],
  ['印度三夺 T20 板球世界杯', 'joy'],
  ['全球第五暖的二月', 'quiet'],
  ['图灵奖授予量子信息先驱', 'joy'],
  ['反质子坐上了卡车', 'wonder', 'doubleHelix'],

  ['四名宇航员飞向月球', 'hope'],
  ['飞越月背，信号中断 40 分钟', 'wonder'],
  ['大西洋翻转环流或将减弱', 'quiet'],
  ['马拉松正式比赛跑进两小时', 'joy'],
  ['阿联酋宣布退出欧佩克', 'quiet'],
  ['月球地下冰的新线索', 'wonder', 'saturn'],
  ['刚果（金）与乌干达出现埃博拉疫情', 'quiet'],
  ['西欧热浪来得早', 'quiet'],
  ['胰腺癌新药试验公布结果', 'hope', 'butterfly'],
  ['疫苗研究公布人体试验结果', 'hope', 'doubleHelix'],
  ['世界杯开幕，首次 48 队', 'joy'],
  ['美伊签署谅解备忘录', 'hope'],
  ['英国首相斯塔默宣布辞职', 'quiet'],

  ['人造细胞在镜头下分裂', 'wonder'],
  ['俄奥委会获暂时解禁', 'hope'],
  ['西班牙加时战胜阿根廷', 'joy'],
  ['法国西南部燃起山火', 'quiet'],
  ['日本熊本发生强震', 'quiet'],
  ['美国批准 mRNA 流感疫苗', 'hope', 'doubleHelix'],
  ['冰岛与西班牙迎来日全食', 'wonder'],
  ['S301 绕银河系中心黑洞飞驰', 'wonder', 'saturn'],
  ['山洪冲进尼泊尔北部河谷', 'quiet'],
  ['GPT-6 Astra 发布', 'wonder'],
  ['流体难题，AI 证明待核', 'wonder', 'doubleHelix'],
  ['爱知·名古屋亚运会开幕', 'joy'],
  ['联合国大会一般性辩论开幕', 'hope', 'palm'],

  ['“星舰”首次进入地球轨道', 'wonder'],
  ['诺奖授予光遗传学先驱', 'joy', 'doubleHelix'],
  ['闰秒将告别 UTC', 'wonder', 'ring'],
  ['卢拉连任巴西总统', 'wonder'],
  ['最年轻的 F1 世界冠军诞生', 'joy'],
  ['美国中期选举，民主党赢得两院', 'wonder'],
  ['机械臂接住“星舰”飞船', 'wonder'],
  ['旅行者 1 号距地球一光日', 'wonder'],
  ['西班牙大选，人民党席位最多', 'quiet'],
  ['天问二号采到小行星样品', 'wonder', 'saturn'],
  ['诺贝尔和平奖在奥斯陆颁发', 'hope', 'butterfly'],
  ['印度与欧盟签署自贸协定', 'hope'],
  ['子弹库战国帛书，三卷重聚', 'hope', 'butterfly'],
  ['再见了，2026', 'hope', 'heart'],
];

export const weekPortraits = YEAR_WEEKS.map(({ week, shell, headline }) => {
  const [title, mood, shape] = cuts[week - 1];
  const score = week === 17 ? '1:59:30' : week === 24 ? '48' : week === 29 ? '1–0' : '';
  return { title, detail: headline, score, mood, shell: shape ?? shell };
});

// Four groups of 13, with one empty position on each axis. The extra
// (53rd) week closes the circle at midnight, from which the first departed.
export function weekAngle(index: number): number {
  return (index + 1 + Math.min(3, Math.floor(index / 13))) * Math.PI / 28;
}
