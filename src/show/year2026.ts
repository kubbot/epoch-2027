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

// Primary event and context for the hold view and calendar. Dates and sources in docs/calendar-sources.md.
const ROWS: Row[] = [
  [1, '01.01', '01.04', 'science', 'EAST 装置的等离子体密度突破常规上限', '保加利亚启用欧元，成为欧元区第 21 个成员', 'star', 0.86, true],
  [2, '01.05', '01.11', 'space', '1 月 8 日 NASA 宣布 Crew-11 提前返航', '哈勃在 Cloud-9 气体云中没找到恒星', 'ring', 0.66, false],
  [3, '01.12', '01.18', 'science', '研究人员公布肯尼亚出土的“能人”骨架细节', '气候公报称，2025 年是有记录以来第三热的年份', 'spiral', 0.82, true],
  [4, '01.19', '01.25', 'world', '美国政府宣布已完成退出世卫组织的手续', '达沃斯年会以“对话的精神”为主题', 'peony', 0.66, false],
  [5, '01.26', '02.01', 'world', '印度与欧盟结束自由贸易协定谈判', 'AlphaGenome 预测基因变异影响的研究发表', 'doubleHelix', 0.7, false],
  [6, '02.02', '02.08', 'sport', '米兰－科尔蒂纳冬奥会开幕', '美俄《新削减战略武器条约》到期', 'chrysanthemum', 0.86, true],
  [7, '02.09', '02.15', 'science', '研究人员发现，一小段 RNA 能复制自身序列', '第 62 届慕尼黑安全会议开幕', 'spiral', 0.66, false],
  [8, '02.16', '02.22', 'ai', '印度人工智能影响力峰会在新德里举行', '米兰－科尔蒂纳冬奥会在维罗纳闭幕', 'ring', 0.68, false],
  [9, '02.23', '03.01', 'world', '美国和以色列对伊朗发动联合军事行动', '伊朗随后还击，联合国秘书长呼吁停火', 'peony', 0.88, true],
  [10, '03.02', '03.08', 'sport', '印度第三次赢得男子板球 T20 世界杯冠军', '米兰－科尔蒂纳冬残奥会开幕', 'crossette', 0.72, false],
  [11, '03.09', '03.15', 'earth', '气候公报显示，今年二月的全球均温排历史同期第五', '西欧多地降雨异常，发生洪灾', 'willow', 0.68, false],
  [12, '03.16', '03.22', 'science', '两位量子信息科学先驱获 2025 年图灵奖', '欧洲核子研究中心宣布发现新的双粲重子', 'saturn', 0.72, false],
  [13, '03.23', '03.29', 'science', '欧洲核子研究中心用卡车在园区内运送反质子', '华威大学团队确认 118 颗系外行星', 'star', 0.68, false],
  [14, '03.30', '04.05', 'space', '阿耳忒弥斯 II 发射，人类时隔半个多世纪再度飞向月球', '鲁宾天文台公布一万一千多颗新发现的小行星', 'spiral', 0.92, true],
  [15, '04.06', '04.12', 'space', '飞船绕过月背，飞到离地球约 40.7 万公里处', '无线电信号按计划中断了约 40 分钟', 'ring', 0.9, true],
  [16, '04.13', '04.19', 'earth', '研究推算，本世纪末大西洋翻转环流或减弱约一半', '这一估算基于中等排放情景', 'willow', 0.68, false],
  [17, '04.20', '04.26', 'sport', '萨韦在伦敦夺冠，马拉松正式比赛首次跑进两小时', '冠亚军分别跑出 1:59:30 和 1:59:41', 'crossette', 0.88, true],
  [18, '04.27', '05.03', 'world', '阿联酋宣布退出欧佩克和欧佩克＋', '决定自 5 月 1 日起生效', 'peony', 0.68, false],
  [19, '05.04', '05.10', 'space', '月船二号雷达数据为月球地下冰提供新证据', '线索来自阳光照不到的月球极地陨石坑', 'doubleHelix', 0.68, false],
  [20, '05.11', '05.17', 'health', '刚果（金）和乌干达出现埃博拉疫情', '世卫组织将疫情列为国际关注的突发公共卫生事件', 'chrysanthemum', 0.7, false],
  [21, '05.18', '05.24', 'earth', '西欧多地在五月遭遇罕见热浪', '多个气象站录得破纪录的高温', 'willow', 0.7, false],
  [22, '05.25', '05.31', 'health', '转移性胰腺癌二线治疗试验公布结果', '与化疗组相比，口服新药组的中位总生存期更长', 'star', 0.68, false],
  [23, '06.01', '06.07', 'ai', '英国团队公布 AI 辅助设计的冠状病毒疫苗试验结果', '39 名健康志愿者参加了试验，研究观察到免疫反应', 'spiral', 0.7, false],
  [24, '06.08', '06.14', 'sport', '美加墨世界杯开幕，参赛队首次增至 48 支', '墨西哥在揭幕战中 2–0 战胜南非', 'chrysanthemum', 0.94, true],
  [25, '06.15', '06.21', 'world', '美国与伊朗签署谅解备忘录', '伊朗媒体公布了双方签字的文件照片', 'ring', 0.76, false],
  [26, '06.22', '06.28', 'world', '英国首相斯塔默宣布辞职', '委内瑞拉两次强震只相隔 39 秒', 'peony', 0.68, false],
  [27, '06.29', '07.05', 'science', '研究人员拍下了人造细胞 SpudCell 的分裂过程', '显微镜下，一颗椭圆形的细胞分成了两颗', 'saturn', 0.72, false],
  [28, '07.06', '07.12', 'sport', '国际奥委会暂时解除对俄罗斯奥委会的停权处罚', '这项处罚始于 2023 年 10 月', 'ring', 0.68, false],
  [29, '07.13', '07.19', 'sport', '世界杯决赛，西班牙加时 1–0 战胜阿根廷', '这是西班牙男足第二次捧起大力神杯', 'chrysanthemum', 0.96, true],
  [30, '07.20', '07.26', 'earth', '法国西南部两场山火烧进大片松林', '英国新任首相伯纳姆发表就职演说', 'willow', 0.74, false],
  [31, '07.27', '08.02', 'world', '日本熊本发生强震，日本气象厅初报震级为 7.1', '沙特等 14 国支持筹建红海海上防卫联盟', 'peony', 0.68, false],
  [32, '08.03', '08.09', 'health', '美国批准一款 mRNA 流感疫苗', '这款疫苗获准用于 50 岁及以上人群', 'spiral', 0.72, false],
  [33, '08.10', '08.16', 'space', '日全食带扫过冰岛西部和西班牙北部', '全食最长持续约 2 分 18 秒', 'ring', 0.92, true],
  [34, '08.17', '08.23', 'space', '研究人员在银河系中心发现恒星 S301', '它绕中心黑洞一圈只需 8.7 年', 'doubleHelix', 0.72, false],
  [35, '08.24', '08.30', 'earth', '西藏境内冰岩崩塌，洪水冲进尼泊尔北部河谷', '沿岸住房和道路被冲毁', 'willow', 0.74, false],
  [36, '08.31', '09.06', 'ai', 'OpenAI 发布 GPT-6 Astra', '联大通过决议，倡议在地图上准确呈现各洲面积', 'saturn', 0.74, false],
  [37, '09.07', '09.13', 'ai', '研究者公布 AI 提出的纳维–斯托克斯证明，尚待核验', '克雷数学研究所回应了这项进展', 'spiral', 0.9, true],
  [38, '09.14', '09.20', 'sport', '第 20 届亚运会在日本爱知县名古屋市开幕', '开幕式在瑞穗田径场举行', 'crossette', 0.72, false],
  [39, '09.21', '09.27', 'world', '第 81 届联合国大会一般性辩论开幕', '大会建议每次发言控制在 15 分钟内', 'peony', 0.68, false],
  [40, '09.28', '10.04', 'space', '“星舰”首次进入地球轨道，部署 26 颗星链卫星', '飞船在轨约三小时后提前结束任务', 'ring', 0.78, false],
  [41, '10.05', '10.11', 'science', '三位光遗传学先驱获诺贝尔生理学或医学奖', '物理学奖表彰了冰立方中微子天文台的研究', 'chrysanthemum', 0.86, true],
  [42, '10.12', '10.18', 'science', '国际计量大会决定让协调世界时连续计时', '按决议，新规将于 2027 年 5 月 20 日生效', 'star', 0.76, false],
  [43, '10.19', '10.25', 'world', '巴西总统选举第二轮投票，卢拉赢得连任', '巴西高等选举法院公布了投票结果', 'spiral', 0.7, false],
  [44, '10.26', '11.01', 'sport', '20 岁的安东内利成为最年轻的 F1 世界冠军', '他在墨西哥城站拿到第三名，锁定年度冠军', 'crossette', 0.72, false],
  [45, '11.02', '11.08', 'world', '美联社测算，民主党在美国中期选举中赢得两院多数', '新西兰举行议会选举', 'peony', 0.86, true],
  [46, '11.09', '11.15', 'space', '发射塔机械臂首次接住“星舰”第二级飞船', '同次试飞的助推器在墨西哥湾受控溅落', 'doubleHelix', 0.8, false],
  [47, '11.16', '11.22', 'space', '旅行者 1 号距地球一光日，信号要走整整 24 小时', '黎曼猜想证明公布，待学界审阅', 'spiral', 0.98, true],
  [48, '11.23', '11.29', 'world', '西班牙大选，人民党赢得的众议院席位最多', '据西班牙广播电视台当晚统计，该党席位未单独过半', 'ring', 0.7, false],
  [49, '11.30', '12.06', 'space', '天问二号成功采集小行星 2016 HO3 的样品', '盖亚第四批数据发布，收录约 1.5 万亿次观测', 'star', 0.86, true],
  [50, '12.07', '12.13', 'world', '奥斯陆举行诺贝尔和平奖颁奖典礼', '本年度和平奖得主是纳维·皮莱', 'chrysanthemum', 0.8, false],
  [51, '12.14', '12.20', 'world', '印度与欧盟在布鲁塞尔签署自由贸易协定', '双方在一月结束谈判，协定覆盖约 20 亿人', 'doubleHelix', 0.72, false],
  [52, '12.21', '12.27', 'culture', '国家文物局宣布，子弹库战国帛书第一卷已回国', '另外两卷去年五月回国，三卷至此重聚', 'peony', 0.74, false],
  [53, '12.28', '12.31', 'culture', '各个时区依次迎来 2027 年', '基里蒂马蒂岛最先迎来新年', 'star', 0.98, true],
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
