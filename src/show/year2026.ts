import type { ShellKind } from './fireworks';

export type YearCategory = 'space' | 'science' | 'ai' | 'earth' | 'world' | 'sport' | 'culture' | 'health';

export interface YearWeek {
  week: number;
  start: string;
  end: string;
  month: number;
  monthStart: boolean;
  category: YearCategory;
  headline: string;
  also?: string;
  shell: ShellKind;
  scale: number;
  major: boolean;
}

export const YEAR_INTRO = 3.4;
export const WEEK_DUR = 1.28;
export const YEAR_OUTRO = 4.9;
export const YEAR_WEEKS_COUNT = 53;
export const YEAR_DUR = YEAR_INTRO + YEAR_WEEKS_COUNT * WEEK_DUR + YEAR_OUTRO;
export const YEAR_WEEK_START = (index: number) => YEAR_INTRO + index * WEEK_DUR;
export const YEAR_OUTRO_START = YEAR_INTRO + YEAR_WEEKS_COUNT * WEEK_DUR;

export const YEAR_CATS: Record<YearCategory, { label: string; en: string; colors: [string, string] }> = {
  space: { label: '太空', en: 'SPACE', colors: ['#BFE6FF', '#EAF7FF'] },
  science: { label: '科学', en: 'SCIENCE', colors: ['#FFFFFF', '#FFE3B8'] },
  ai: { label: 'AI', en: 'AI', colors: ['#6FE6FF', '#B49BFF'] },
  earth: { label: '地球', en: 'EARTH', colors: ['#8BE9BE', '#D9FFF0'] },
  world: { label: '世界', en: 'WORLD', colors: ['#FFD9A0', '#FFF1D6'] },
  sport: { label: '体育', en: 'SPORT', colors: ['#FF9A7C', '#FFD36B'] },
  culture: { label: '文化', en: 'CULTURE', colors: ['#FF9DB0', '#FFD3C2'] },
  health: { label: '健康', en: 'HEALTH', colors: ['#9FF0E0', '#FFFFFF'] },
};

type Row = [number, string, string, YearCategory, string, string | undefined, ShellKind, number, boolean];

const ROWS: Row[] = [
  [1, '01.01', '01.04', 'science', 'EAST 托卡马克突破等离子体密度极限', '保加利亚加入欧元区，欧元区扩至 21 国', 'star', 0.86, true],
  [2, '01.05', '01.11', 'space', '公理 4 号升空，印度宇航员首登国际空间站', '2025 年确认成为有记录以来第三热年份', 'ring', 0.66, false],
  [3, '01.12', '01.18', 'science', '最完整的“能人”骨架公布：人类演化补上一环', '“小红点”谜底：年轻的超大质量黑洞', 'spiral', 0.82, true],
  [4, '01.19', '01.25', 'world', '美国正式退出世界卫生组织', '达沃斯论坛举行：重建信任', 'peony', 0.66, false],
  [5, '01.26', '02.01', 'world', '印度—欧盟自贸协定达成，覆盖 20 亿人', 'AlphaGenome：AI 预测基因变异影响', 'doubleHelix', 0.7, false],
  [6, '02.02', '02.08', 'sport', '米兰—科尔蒂纳冬奥会开幕', '《新削减战略武器条约》到期', 'chrysanthemum', 0.86, true],
  [7, '02.09', '02.15', 'science', '核酶首次实现自我复制，生命起源再近一步', '慕尼黑安全会议举行', 'spiral', 0.66, false],
  [8, '02.16', '02.22', 'ai', '新德里 AI 影响峰会：全球南方共议治理', '冬奥会闭幕；朝鲜劳动党九大召开', 'ring', 0.68, false],
  [9, '02.23', '03.01', 'world', '美以空袭伊朗，中东局势骤变', '巴基斯坦宣布对阿富汗塔利班“开战”', 'peony', 0.88, true],
  [10, '03.02', '03.08', 'sport', '印度第三次夺得 T20 世界杯冠军', '米兰—科尔蒂纳冬残奥会举行', 'crossette', 0.72, false],
  [11, '03.09', '03.15', 'earth', '研究证实：全球变暖自 2015 年起加速', '哈萨克斯坦公投通过新宪法', 'willow', 0.68, false],
  [12, '03.16', '03.22', 'ai', '图灵奖授予量子信息两位奠基人', 'LHCb 发现双粲重子 Ξcc⁺', 'saturn', 0.72, false],
  [13, '03.23', '03.29', 'science', '反物质首次实现公路运输', '45 颗近邻系外行星入选宜居候选', 'star', 0.68, false],
  [14, '03.30', '04.05', 'space', '阿耳忒弥斯 II 发射：人类时隔 54 年重返月球轨道', 'Rubin 天文台新发现 1.1 万颗小行星', 'spiral', 0.92, true],
  [15, '04.06', '04.12', 'space', '阿耳忒弥斯 II 飞越月背：人类最远 40.7 万公里', '匈牙利大选：欧尔班 16 年执政落幕', 'ring', 0.9, true],
  [16, '04.13', '04.19', 'earth', '研究：大西洋经向翻转环流本世纪末或减弱 42–58%', '阿尔茨海默病抗体治疗系统综述发布', 'willow', 0.68, false],
  [17, '04.20', '04.26', 'sport', '萨韦伦敦马拉松 1:59:30，人类首次跑进 2 小时', '美国延长对伊朗停火；罗马尼亚政府倒台', 'crossette', 0.88, true],
  [18, '04.27', '05.03', 'world', '阿联酋宣布退出欧佩克，结束六十年成员史', '华威大学团队新确认 118 颗系外行星', 'peony', 0.68, false],
  [19, '05.04', '05.10', 'space', '月船二号雷达数据：月球再度发现地下冰证据', 'APOE ε2：长寿基因增强 DNA 损伤修复', 'doubleHelix', 0.68, false],
  [20, '05.11', '05.17', 'health', '刚果（金）埃博拉疫情，世卫拉响全球警报', '维也纳欧歌赛：保加利亚歌手 Dara 夺冠', 'chrysanthemum', 0.7, false],
  [21, '05.18', '05.24', 'earth', '欧洲遭遇创纪录热浪，多国气温破表', '山西留神峪煤矿事故致 82 人遇难', 'willow', 0.7, false],
  [22, '05.25', '05.31', 'health', '口服新药 daraxonrasib：胰腺癌生存期近乎翻倍', '几内亚议会选举执政阵营胜出', 'star', 0.68, false],
  [23, '06.01', '06.07', 'ai', 'AI 设计的疫苗首次进入人体临床试验', '首例碱基编辑人类胚胎研究公开（预印本）', 'spiral', 0.7, false],
  [24, '06.08', '06.14', 'sport', '世界杯开幕：48 队首次横跨加美墨三国', '马斯克成首位万亿美元富豪；圣家堂最高塔祝圣', 'chrysanthemum', 0.94, true],
  [25, '06.15', '06.21', 'world', '美伊签署《伊斯兰堡备忘录》，结束伊朗战争', '哥伦比亚大选：德埃斯普列利亚当选', 'ring', 0.76, false],
  [26, '06.22', '06.28', 'world', '英国首相斯塔默宣布辞职', '委内瑞拉西部连遭 7.2 / 7.5 级双震', 'peony', 0.68, false],
  [27, '06.29', '07.05', 'science', 'SpudCells 问世：非生命分子组装出“人造细胞”', '热带风暴“美莎克”袭海南、越南，逾 150 人遇难', 'saturn', 0.72, false],
  [28, '07.06', '07.12', 'sport', '国际奥委会解除对俄罗斯奥委会禁令', '《伊斯兰堡备忘录》破裂，美伊冲突再起', 'ring', 0.68, false],
  [29, '07.13', '07.19', 'sport', '西班牙加时 1–0 阿根廷，二夺世界杯', '柯尔打破尘封 27 年的一英里世界纪录', 'chrysanthemum', 0.96, true],
  [30, '07.20', '07.26', 'earth', '欧洲山火肆虐，法西葡 30 万人撤离', '安迪·伯纳姆就任英国首相；英联邦运动会开幕', 'willow', 0.74, false],
  [31, '07.27', '08.02', 'world', '日本熊本 7.1 级地震，至少 30 人遇难', '红海 14 国军事联盟宣布成立', 'peony', 0.68, false],
  [32, '08.03', '08.09', 'health', 'FDA 批准全球首个 mRNA 流感疫苗', '沙特、巴基斯坦、土耳其签署《麦加防务协定》', 'spiral', 0.72, false],
  [33, '08.10', '08.16', 'space', '欧洲日全食：时隔 27 年再临大陆', '哥伦比亚 7.4 级地震致 358 人遇难', 'ring', 0.92, true],
  [34, '08.17', '08.23', 'space', '银河系中心发现最快恒星 S301：8.7 年绕黑洞一圈', '美国宣布对伊朗“经济 D 日”', 'doubleHelix', 0.72, false],
  [35, '08.24', '08.30', 'earth', '尼泊尔—西藏边境山体滑坡洪水，逾 5,400 人遇难', '挪威国王哈拉尔五世逝世；NASA 罗曼望远镜升空', 'willow', 0.74, false],
  [36, '08.31', '09.06', 'ai', 'OpenAI 开始推送 GPT-6 Astra', '联合国大会通过决议：推广 Equal Earth 投影', 'saturn', 0.74, false],
  [37, '09.07', '09.13', 'ai', 'AI 提出纳维–斯托克斯证明，千禧难题疑似告破', '猪肾移植桥接人体存活 271 天', 'spiral', 0.9, true],
  [38, '09.14', '09.20', 'sport', '爱知—名古屋亚运会开幕', '美国首次承认在轨部署“太空控制武器”', 'crossette', 0.72, false],
  [39, '09.21', '09.27', 'world', '摩洛哥选出首位女总理', '印度、尼泊尔季风洪水致逾百人遇难', 'peony', 0.68, false],
  [40, '09.28', '10.04', 'space', '星舰首次入轨，部署 26 颗星链 V3 卫星', 'G7 紧急释放 1 亿桶石油抑油价', 'ring', 0.78, false],
  [41, '10.05', '10.11', 'science', '诺贝尔生理学或医学奖：光遗传学三位先驱获奖', '物理学奖：IceCube 中微子天文学', 'chrysanthemum', 0.86, true],
  [42, '10.12', '10.18', 'science', '国际计量大会投票废除闰秒，UTC 将连续计时', '全球最古老沉船（前 2400–2700 年）现身土耳其', 'star', 0.76, false],
  [43, '10.19', '10.25', 'world', '巴西大选：卢拉逆转连任总统', '塞尔维亚“学生名单”胜选；法国生活成本抗议', 'spiral', 0.7, false],
  [44, '10.26', '11.01', 'sport', '安东内利 20 岁 68 天加冕最年轻 F1 世界冠军', '以色列大选：内塔尼亚胡阵营失去多数', 'crossette', 0.72, false],
  [45, '11.02', '11.08', 'world', '美国中期选举：民主党赢得参众两院', '新西兰国家党失去多数', 'peony', 0.86, true],
  [46, '11.09', '11.15', 'space', '星舰轨道级飞船首次被发射塔机械臂成功回收', '微软、FAA 等连环故障致全球大范围断网', 'doubleHelix', 0.8, false],
  [47, '11.16', '11.22', 'space', '旅行者 1 号飞越一光日 · AI 辅助证明黎曼猜想', 'APEC 深圳：中俄美领导人首次三方会晤', 'spiral', 0.98, true],
  [48, '11.23', '11.29', 'world', '西班牙大选：人民党赢得多数，住房危机改写政局', '黄仁勋辞任 11 天后回归英伟达；GTA VI 首发', 'ring', 0.7, false],
  [49, '11.30', '12.06', 'space', '天问二号成功采集小行星卡莫奥阿莱瓦样品', 'WMO：2026–27 厄尔尼诺为 1950 年以来最强', 'star', 0.86, true],
  [50, '12.07', '12.13', 'world', '2026 诺贝尔和平奖授予国际法学家纳维·皮莱', '盖亚 DR4 发布：15 万亿次观测、28 亿天体', 'chrysanthemum', 0.8, false],
  [51, '12.14', '12.20', 'world', '印度—欧盟签署自贸协定，覆盖 20 亿人', '菲律宾副总统莎拉·杜特尔特被弹劾定罪', 'doubleHelix', 0.72, false],
  [52, '12.21', '12.27', 'culture', '现存最早帛书回归中国', '遥感五十六号 04–09 星成功发射；央企资产超百万亿', 'peony', 0.74, false],
  [53, '12.28', '12.31', 'culture', '跨年夜：全世界一起告别 2026', '2027 年倒计时开启', 'star', 0.98, true],
];

const MONTH_START_WEEKS = new Set([1, 6, 10, 14, 19, 23, 28, 32, 37, 41, 45, 49]);

export const YEAR_WEEKS: YearWeek[] = ROWS.map(([week, start, end, category, headline, also, shell, scale, major]) => {
  let month = 1;
  for (const b of MONTH_START_WEEKS) if (week >= b) month = Math.min(12, Math.floor([1, 6, 10, 14, 19, 23, 28, 32, 37, 41, 45, 49].indexOf(b)) + 1);
  return {
    week, start, end, month, monthStart: MONTH_START_WEEKS.has(week), category, headline, also, shell, scale, major,
  };
});

export const YEAR_MONTH_LABELS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];

export function yearWeekAt(t: number): number {
  const i = Math.floor((t - YEAR_INTRO) / WEEK_DUR);
  return Math.max(0, Math.min(YEAR_WEEKS_COUNT - 1, i));
}
