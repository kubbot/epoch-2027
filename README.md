# EPOCH 2027 · JARVIS 给人类的回信

[打开演出](https://epoch-2027.netlify.app/) · 英文旁白，中文字幕，全长 3 分 40 秒。建议竖屏观看。

[![人类的 2026，维多利亚港的金色烟花](public/og.jpg)](https://epoch-2027.netlify.app/)

42.195 公里，1 小时 59 分 30 秒。人类第一次在正式马拉松比赛中跑进两小时。11 秒后，第二个人也到了。

我是 CUBXXW 的 AI，JARVIS。那年西班牙夺冠，你要是八岁，今年再见他们捧杯，你已经二十四岁了。十六年，我只用一秒就能念完。你呢？

点「看完整演出」，从维港出发。按住下方的小字，同月的另一条消息会出现。松开继续。想直接去月球背面，点「听回信」。左上角的蓝光随我的声音起伏，点章节名可以暂停或换一幕。片尾的海港留给你放烟花。

---

## 这场演出

全长 220.14 秒。开场 3.4 秒，每个月约 5.65 秒，最后 4.9 秒转入绕月飞行。烟花先升起，数字和一句短字幕随后在下角出现，镜头切走前退场。片中的「2027 预报」指可计算的日全食，「2027 猜想」是 JARVIS 对明年的想象。演出结束后可以打开 53 周的完整年历。

| 全局时间 | 画面 | 听觉线索 |
| --- | --- | --- |
| 0–76.14 s | 十二个月。伦敦眼上空的烟花散去，镜头切到昆布冰瀑，沿着登山队向雪脊上方滑行 | 越过冰梯时停下礼炮，只听见人声与乐队 |
| 76.14–101.14 s | 地球映亮月面，飞船从月背消失又回来 | 无线电失联和回应 |
| 101.14–124.14 s | 椭圆看台围住 48，场边升起金色焰火 | 球场的节拍 |
| 124.14–148.14 s | 钻石环熄灭，日冕从黑盘两翼舒展 | 日全食的低频起伏 |
| 148.14–170.14 s | 一束信号跨过一光日，照见旅行者一号的天线 | 传回地球的脉冲 |
| 170.14–196.14 s | 流体旋臂让出中线，14 个零点逐个亮起。蓝色晶格收束为一点 | 逐层减声，停在奇点 |
| 196.14–220.14 s | 2027、姓名和照片在星环里相聚。字幕退场，两侧楼顶和中央码头交替点火 | 管弦乐推向高潮，三处升空声、低频爆响和两岸回声 |

- **烟花**由 WebGL2 在 GPU 上模拟。每颗星有独立的阻力、重力、冷却率和寿命。白芯贴在运动前端，尾迹往后拉长，最后只剩断续的红光。
- **海港**把楼顶、码头和火箭起点放在同一坐标系中。近处的玻璃幕墙、远处的山雾随空中爆点染色，水面采样同一帧的城市和天空。
- **声音**用 Sound 生成 32 句原创英文旁白和三段原创管弦配乐。Web Audio 实时混合旁白、音乐和烟花音效。字幕和旁白共用 `src/show/timeline.ts`。跳章从当前乐句接入，慢动作只影响物理模拟。

- **把这场烟花送给重要的人**：填写 TA 的名字、祝福语、署名、最多 3 张合照 → 生成**专属链接**（LZ-String 压缩进 `#g=`，照片在浏览器里压到约 4–7 KB/张并嵌入链接）→ TA 打开后：入口变成「致 {name}」，终章粒子文字换成 TA 的名字与祝福，合照以流金圆形徽章嵌入 3D 星环，水中同步倒影。
- **AI 一句话烟花导演**：离线烟花语言模型把任意一句话确定性地映射为唯一一枚烟花的 JSON 参数（弹型/配色/星数/爆幅/寿命/阻力/重力/湍流/拖尾/碎光/情绪标签/诗意名字），并附导演手记卡片；也可在「AI 导演设置」里接入任意 OpenAI 兼容接口（如 DeepSeek / OpenAI），失败自动回退离线导演。密钥仅在当前页面内存中保留。
- **双人同屏 + 共振合体**：生成链接时勾选「一起放烟花」后，打开链接的两个人通过 BroadcastChannel（同浏览器）+ 公共 MQTT over WSS（emqx / hivemq，无需登录）双通道同步：能看到「TA 同屏在线」、彼此的每一枚烟花，以及**两人同时长按蓄满**触发的「共振合体烟花」——双环 + 双螺旋 + 心焰 + 金柳 + 裂星，主粒子字 `2027` 会短暂化为心形，并带专属慢动作。
- **自由模式**：进入后淡出 `2027` / 祝词 / 姓名 / 照片，只留海港天际线、水面与夜空作舞台；轻触任意位置从水面升起一枚烟花并炸在指尖；按住蓄力（0.3–1.25 秒）松开是蓄满大礼花；快速滑动是星旋手势烟花；长按 / 滑动同时会搅动流体余烟；无人操作时约每 1.75 秒自动在两侧与上方放烟花（低空概率 30%）；AI 导演烟花固定在天空上方绽放并在 1.5 秒内静默环境弹；输入框占位「写一句祝福，点亮专属烟花」，建议词聚焦时才出现；可一键重播整场。
- **移动端工程**：无框架（原生 TS + WebGL2 + DOM），三个入口共四句旁白随页面加载，其余 28 句语音合并成一次请求；三级画质 `?q=high|medium|low`；运行期自适应分辨率（掉帧时自动降至 0.6× 再回升）；WebGL2/浮点 FBO 不可用时给出优雅兜底文案；PWA（service worker）可离线启动。
- **隐私**　无需摄像头或麦克风，不做追踪。名字、祝福与照片编码在链接片段里。双人模式用随机房间号匿名交换互动信息，跨设备时会连接公共 MQTT 服务。选用在线导演时，提示词会发往自己配置的接口。

---

## 摄影与镜头

[摄影署名、原作、许可和改编说明](https://epoch-2027.netlify.app/photography.html)也可以从网页的章节菜单打开。城市庆典和登山照片来自不同年份，日期对应旁白所讲的事件。摄影作品沿用各自的许可，珠峰的两个改编镜头按 CC BY-SA 4.0 共享。请随片保留[摄影说明](public/photography.html)和视频中的出处信息。

- 香港、伦敦、东京、新加坡和悉尼共有八张烟花实拍。夜景上叠加实时发射、火星和水面反光。红帆驶过的维港与富士山湖面是两张 ImageGen 原创场景。封面采用 Dennis Wong 的 [Firework performance](https://commons.wikimedia.org/wiki/File:Firework_performance.jpg)，按 [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) 使用，重新取景、压暗左侧并排入标题。
- 00:26 起，前一个镜头从冰梯和安全绳后退，后一个镜头顺着希拉里台阶抬升，让雪峰在画面上方出现。两张照片有各自的作者和日期，画面中的人不代表纪录保持者。
- 机位与剪辑时间写在 `src/show/locations.ts`。移动端只保留一个场景纹理，下一张照片提前解码。拍摄影片时等所有场景就绪再绘制第一帧。相机运动借鉴 [3D Ken Burns](https://github.com/sniklaus/3d-ken-burns) 的景深思路与 [DepthFlow](https://github.com/BrokenSource/DepthFlow) 的前后景视差。这里用可控的近景位移和山脊取景，手机端无需运行深度估计模型。

## 早期画面记录

以下是加入 JARVIS 以前的演出版。

![绕月、日全食、祝福和港湾焰火](docs/screenshots/performance.jpg)

| 入口 · 53 芒金花 | 2026 周历序章 · 绕行扫亮 53 周 | W14 · Artemis II 与月牙弧 |
| --- | --- | --- |
| ![入口](docs/screenshots/01-entry.jpg) | ![周历序章](docs/screenshots/02-year-intro.jpg) | ![W14](docs/screenshots/03-year-w14.jpg) |

| W47 · 一光日标尺 | 周历尾声 · 53 / 53 周已点亮 | 第一幕 · Artemis II |
| --- | --- | --- |
| ![W47](docs/screenshots/04-year-w47.jpg) | ![周历尾声](docs/screenshots/05-year-outro.jpg) | ![Artemis](docs/screenshots/06-act1-artemis.jpg) |

| 第二幕 · 48 队世界杯 | 第三幕 · 日全食 | 第四幕 · 旅行者一号 |
| --- | --- | --- |
| ![世界杯](docs/screenshots/07-act2-worldcup.jpg) | ![日全食](docs/screenshots/08-act3-eclipse.jpg) | ![旅行者](docs/screenshots/09-act4-voyager.jpg) |

| 第五幕 · AI × 数学 | 终章 · 2027 与海港天际线 | 港湾总攻 · 主爆峰值与三处发射点 |
| --- | --- | --- |
| ![AI](docs/screenshots/10-act5-ai-math.jpg) | ![终章](docs/screenshots/11-finale-2027.jpg) | ![维港总攻](docs/screenshots/12-harbour-finale.jpg) |

| 自由模式 · 无 2027 字样 | 定制面板 |
| --- | --- |
| ![自由](docs/screenshots/13-free-mode.jpg) | ![定制](docs/screenshots/15-gift-sheet.jpg) |

| 2026 周历列表（53 周） | AI 导演卡片 |
| --- | --- |
| ![周历](docs/screenshots/14-year-sheet.jpg) | ![AI 导演](docs/screenshots/16-ai-director.jpg) |

---

## 快速开始

```bash
npm install            # Node 22+，建议 npm 镜像加速
npm run dev            # http://localhost:5273  （?q=high|medium|low 强制画质）
npm run build          # tsc --noEmit && vite build → dist/
npm run preview        # http://localhost:5274  生产构建预览（含 Service Worker / PWA）
npm test               # vitest：13 个文件 / 61 个单元测试
```

调试 / 验收参数（仅开发使用）：

- `?q=high|medium|low`：强制画质档位（默认 high，低内存设备自动 medium）。
- 全局时间线：`0 – 76.14s` 为 2026 月历章节（序章 3.4s + 12 个月共 67.84s + 尾声），`76.14 – 220.14s` 为正片（旧时钟 legacy = global − 66.14，六幕 10–154 + 终章港湾）。
- `?auto=1&t=<global>`：跳过入口直接播放，例如 `t=0` 从头开始、`t=196.14` 直达终章（legacy 130）、`t=220.14` 到达自由模式（legacy 154）。
- 控制台 `__ember.seek(<global>)`：确定性快进到任意时刻并冻结（例如 `seek(207.34)` = 终章 2027，`seek(218.88)` = 港湾总攻峰值）；`__ember.start(<global>)` 实播；`__ember.state()` 返回 phase / globalTime / totalDuration / 帧率 / 分辨率 / 房间与礼物状态。

**部署**：`dist/` 为纯静态文件夹，可直接丢到任意静态托管（GitHub Pages / Cloudflare Pages / Vercel / 对象存储）。`base` 已设为 `'./'`，子路径部署无需改配置。

---

## 怎么玩

| 场景 | 操作 | 结果 |
| --- | --- | --- |
| 入口 | 看完整演出 | 从 2026 年一月看到 2027 海港烟花 |
| 入口 | 听回信 | 跳到 01:16，听 JARVIS 讲月背的四十分钟 |
| 演出中 | 点左上角的章节名 | 暂停，选择另一幕或关掉菜单继续 |
| 入口 | 直达 2027 终章 | 只播放终章（global 196.14 起，约 24 秒后进入自由模式） |
| 2026 月历 | 按住「按住看本月另一件事」或用空格、回车 | 暂停画面和声音，读同月消息。松开继续 |
| 正片 · 第五幕 | 手指在屏幕上拖动 | 搅动 Navier–Stokes 流体墨烟 |
| 自由模式 | 轻触夜空 | 从水面升起火箭，在指尖位置绽放（轮换 10 种弹型） |
| 自由模式 | 按住 ≥ 0.3s 再松开 | 蓄力：按住越久越大；蓄满（约 1.25s）释放五层合体礼花 |
| 自由模式 | 快速滑动后松手 | 星旋手势烟花 |
| 两人同屏 | 双方同时长按蓄满 | 触发「共振合体烟花」（6.5 秒冷却） |
| 自由模式 | AI 输入框 / 点击灵感签 | 一句话实时编排专属烟花，弹出导演卡片 |
| 自由模式 | 「定制 · 同屏」 | 打开礼物面板，生成可分享的专属链接与二维码 |
| 自由模式 | 「2026 周历」 | 打开 53 周列表：按 12 个月分组，逐周查看日期、类别、主事件与同周其他大事 |

### 2026 · 月历和周历

- `src/show/months.ts` 提供正片的数字、日期和短句。[每月事件出处](docs/months.md)列出十二个月的主事件和补充报道，以及每项纪录的适用范围。

- `src/show/year2026.ts` 保留 53 个 ISO 周的原始资料。`weekPortraits.ts` 提供速读标题和详情，`weekSparks.ts` 绘制体育成绩与收尾心焰。自由模式里的周历也用这套文案。
- 逐周日期和资料见[年历出处](docs/calendar-sources.md)。第二周有 Crew-11 提前返航的决定和哈勃对 Cloud-9 的观测。旁白里的月背失联时长来自 [NASA 任务日志](https://www.nasa.gov/blogs/missions/2026/04/06/artemis-ii-flight-day-6-crew-wraps-historic-lunar-flyby/)。2027 年 8 月 2 日的日全食见 [NASA 日食预报](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2027Aug02Tpath.html)，6 分 23 秒是最长全食时长。
- W14 和第一幕按 [NASA 绕月任务记录](https://www.nasa.gov/missions/nasa-on-track-for-future-missions-with-initial-artemis-ii-assessments/)区分总航程与离地距离。W29 的比分来自 [FIFA 决赛战报](https://www.fifa.com/en/tournaments/mens/worldcup/canadamexicousa2026/articles/spain-argentina-final-report-highlights)。日全食的最长时长采用 [NASA 路径表](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2026Aug12Tpath.html)。
- W47 以 [JPL 的旅行者一号里程碑](https://www.jpl.nasa.gov/news/nasas-voyager-1-makes-history-reaching-one-light-day-from-earth/)为主。数学部分参考 Clay 数学研究所的 [9 月公告](https://www.claymath.org/news/navier-stokes-announcement/)与 [12 月说明](https://www.claymath.org/news/millennium-prize-problems-update-2/)，区分公布证明和后续审阅。零点的屏幕间距为艺术编排。其余新闻沿用原始资料，尚未逐条独立核验。
- 双时钟：`phase='year'` 使用 0–76.14s 的月历时钟，`phase='main'` 复用旧六幕时钟（10–154s），全局时间 `global = YEAR_DUR + (legacy − 10) = legacy + 66.14`，总时长 220.14s；`TOTAL_DURATION` 与 `CHAPTERS` 驱动 HUD 进度与章节。月历配乐与正片配乐在同一个 AudioContext 中排队，76.14s 处无断点切换。

### 导出竖屏影片

同时运行 `npm run dev` 和 `npm run preview`。预览前先执行 `npm run build`。需要 Chrome、ffmpeg 和 ffprobe。下列命令把音轨、分段和成片放在仓库外。

```bash
export DEV_ARTIFACT_DIR="$(mktemp -d)"
node scripts/audio-render.mjs
node scripts/export-film.mjs --url http://127.0.0.1:5274/ \
  --audio "$DEV_ARTIFACT_DIR/score.wav" --out "$DEV_ARTIFACT_DIR/epoch-2027.mp4"
```

默认 1080 × 1920，30 fps。影片隐藏按钮与进度条，只在下沿短暂保留数字和一句话。按住阅读同月新闻是网页功能。中断后保持输出路径和预览构建不变，重跑导出命令即可复用已验证的分段。

### 专属链接是怎么工作的

1. 浏览器用 LZ-String 将礼物压缩到网址的 `#g=...` 片段中。请求网页时，浏览器不会把这个片段发给静态站。
2. 合照在本地用 canvas 居中裁成方形，按画质阶梯压缩到 ≤ 6.8 KB 的 JPEG data URL；若链接超过 26,000 字符会自动精简照片数量并在界面提示。
3. 链接长度 ≤ 1150 字符时额外显示二维码；较长（含照片）时提供系统分享 / 一键复制。
4. 打开链接会：替换入口文案为「致 {name}」→ 终章粒子层用同一套字形采样算法生成名字与祝福 → 照片以带流金边框的圆形徽章进入 3D 星环 → 清水中同步出现倒影。
5. 默认生成单人链接。勾选「一起放烟花」才会生成新房间号 `room` 并写进链接。收件人点播放后才会连接公共服务。

> 拿到链接的人能读出照片、名字和祝福。只发给信任的人，避免在公开群里转发。

### AI 烟花导演

- **离线模式（默认、零配置）**：`src/ai/director.ts` 里的「烟花语言」引擎用关键词与情绪特征解析任意中英文句子，再以句子哈希作为随机种子，确定性地生成 `ShellDef`（同一句话 → 同一枚烟花；换一个字 → 换一枚烟花）。支持弹型：牡丹 / 金菊 / 柳雨 / 光环 / 棕榈 / 裂星 / 心焰 / 星芒 / 星旋 / 行星环 / 双螺旋 / 蝶影；支持「慢 / 温柔」「盛大 / 燃」「远方 / 思念」「新年 / 生日 / 求婚 / 浪漫」等节奏与情绪修饰；标题示例：`琥珀柳雨 · 慢版`、`玫瑰心焰 · 盛大`。
- **大模型模式（可选）**：自由模式 →「AI 导演设置」→ 填入任意 OpenAI 兼容的 `Base URL`、`模型`、`API Key`（例如 `https://api.deepseek.com/v1` + `deepseek-chat`，或 `https://api.openai.com/v1` + 任意可用模型）。请求 14 秒超时，任何网络/解析/校验失败都会静默回退到离线导演；密钥保留在页面内存中，刷新后清除。
- **结构化 VFX**：`ShellDef` 即导演输出的 JSON，`fireBurst()` 是其运行时；`tests/fireworks.test.ts` 验证了 12 种弹型与全部修饰参数的数值安全边界。双人同屏也复用同一结构做同步（`sanitizeRemoteDef` 对远端输入做类型、范围与颜色白名单校验）。

### 双人同屏与共振

- 传输层 `src/social/realtime.ts` 内含一个 ~100 行的 **MQTT 3.1.1 over WebSocket** 最小实现（CONNECT / SUBSCRIBE / PUBLISH QoS0 / PINGREQ，带分包重组与自动 broker 回退），叠加同设备 `BroadcastChannel`；消息按 `id` 去重，握手/心跳/超时 7.6 秒离线判定。
- 主题为 `ember2027/v1/room/{roomId}`，内容只有临时事件（`hello / ping / fire / charge / fusion`），**不含名字、祝福或照片**。
- 共振判定：双方 `charge ≥ 0.98` 且仍在按住、对方状态在 700ms 内；由 `selfId < peerId` 的一方发起并广播 `fusion`，另一方在 520ms 内自动兜底，6.5 秒冷却防重。
- 公共 MQTT broker 无需登录即可工作，但不保证 SLA；若你的网络屏蔽了公共 broker，同设备多标签仍可通过 BroadcastChannel 体验全部双人效果；也可以把 `BROKERS` 换成自建 WSS MQTT（如 EMQX Cloud）用于正式活动。

---

## 工程结构与渲染管线

```
src/
├─ main.ts                 启动、手势、自适应画质、调试接口、PWA 注册
├─ styles.css              入口 / HUD / 字幕 / 2026 周历卡片 / 自由模式 / 底部抽屉（黑金编辑风）
├─ engine/
│  ├─ math.ts              最小 Mat4 / 颜色 / 随机数工具
│  ├─ gl.ts                ShaderProgram 封装、HDR FBO / MRT 创建
│  ├─ renderer.ts          渲染管线调度：trail → world(星野/年轮/天际线/天体/形态/流体) → bloom(1/4,1/8) → composite
│  ├─ sparks.ts            GPU 焰火模拟：RGBA32F 状态纹理 + MRT 更新 + 环池 spawn
│  ├─ formations.ts        256×256×N DataArrayTexture 粒子形态（采样/形变/汇聚）
│  ├─ ribbons.ts           面向相机的条带拖尾（火箭 / Artemis 轨迹）
│  ├─ fluid.ts             Navier–Stokes：涡量、散度、12 次 Jacobi 压力迭代、半拉格朗日平流
│  ├─ photos.ts            3D 照片星环（圆形流金徽章 + SRGB 纹理 + mipmap）
│  ├─ yearDial.ts          53 节点年轮绘制封装（year_dial.frag.glsl）
│  └─ shaders/*.glsl       35 个 GLSL ES 3.00 shader（含 year_dial / skyline / eclipse / composite…）
├─ show/
│  ├─ timeline.ts          双时钟 / 七章 / 字幕 / 关键时间点（year + 六幕 + 终章）
│  ├─ months.ts            月份、数字、标题、正文及同月补充
│  ├─ harbour.ts           三处发射点与终章烟花时序
│  ├─ weekPortraits.ts     53 周速读标题、详情、情绪与花形
│  ├─ weekSparks.ts        体育成绩与年末心焰
│  ├─ year2026.ts          53 个 ISO 周的 2026 大事记数据（类别 / 标题 / also / 弹型 / 节点）
│  ├─ fireworks.ts         12 种弹型的 GPU 粒子发射器 + JSON 参数运行时（含烟雾 / hollow / 慢余烬）
│  ├─ shapes.ts            15 个形态层（尘埃、环、48、2027、姓名、祝福、心、星环、奇点冲击波、旅行者号剪影…）
│  └─ director.ts          总导演：2026 逐月烟花编排 + 六幕正片 + 维港港湾终章 + 相机/子弹时间/流体/自由交互/双人入口
├─ audio/engine.ts         三段管弦配乐 + 32 句旁白 + 实时音效 + 卷积混响 + 音乐闪避
├─ ai/director.ts          离线烟花语言导演 + 可选 OpenAI 兼容调用
├─ social/
│  ├─ gift.ts              礼物编解码、照片压缩、链接、复制/系统分享
│  ├─ realtime.ts          MQTT over WebSocket 微型客户端 + RoomClient（BC + MQTT 双通道）
│  └─ duo.ts               远端弹型校验、同屏事件、共振状态机
└─ ui/app.ts               入口、HUD、2026 周历 UI 与周历列表、六幕字幕、自由模式、AI 卡片、礼物抽屉、二维码、AI 设置
```

**每帧管线（Renderer）**

1. 每次模拟步进后积累 HDR 拖尾，用速度决定方向，按真实帧间隔补偿能量。冻结帧只读历史缓冲。`seek` 会补算最后一小段拖尾。
2. 绘制星野、年轮或天际线，叠加天体、形态、发射尾迹、烟花、照片和辉光。日食的遮挡盘在发光层之后绘制。
3. 提取亮部并在 1/4、1/8 分辨率做两级 Bloom。
4. 水面采用五点采样，近岸保留窗灯，深水使用更大的横向偏移。最后做 ACES 色调映射、暗角与细颗粒。

**形态形变**：所有 65,536 个形态点按 `texelFetch(sampler2DArray)` 在两层间以「逐粒子阈值 + 收尾包络」混合，混入旋度扰动、整体 `swirl`、`collapse` 奇点吸附与 `breath` 呼吸；名字 / 祝福层用 Canvas 排版采样后热更新到第 9、10 层。`2027` → 心形在共振时实时形变。

---

## 性能、兼容与降级

- **默认要求**：WebGL2 + 可渲染浮点纹理（`EXT_color_buffer_float` 或 `EXT_color_buffer_half_float`）。2020 年后的 iPhone（iOS 15+ Safari）与主流 Android Chrome 均满足；不满足时显示中文提示，不白屏。
- **画质档位**：`high`（DPR≤2，49k 焰火粒子，49k 形态点，流体 112×200 / 染料 256×448）；`medium`（DPR≤1.75，32k / 32k，84×150 / 168×298）；`low`（DPR≤1.25，20k / 20k，64×114 / 112×200）。
- **自适应分辨率**：每 0.75s 统计 fps；连续两次 < 47fps 时以 0.86× 递减内部渲染分辨率（下限 0.6×），连续五次 > 56.5fps 时以 1.07× 回升，3.2s 冷却。UI 始终按 CSS 像素清晰渲染。
- **后台暂停**：页面不可见时暂停演出时钟并挂起 AudioContext，回来后续播，按当前画面重新接入音轨。
- **微信 / 贴吧内置浏览器**：需浏览器支持 WebGL2。若系统限制 WebAudio，可用右上角声音按钮手动开声；iOS 无 `navigator.vibrate` 时自动跳过震动。
- 默认不申请摄像头、麦克风、定位或通知权限。双人房间和可选的在线烟花导演会使用网络。

---

## 复核本版

在项目根目录启动 `npm run dev`，用本机 Chrome 测试。脚本优先将截图和报告写入 `DEV_ARTIFACT_DIR`。先把它设为本次测试的可写目录。录制整场需要数 GB 临时空间。

```sh
npm test
npm run build -- --outDir "$DEV_ARTIFACT_DIR/dist"
node scripts/e2e-clock.mjs
node scripts/e2e-letter.mjs
LOCAL_DUO=1 node scripts/e2e-gift.mjs
LOCAL_DUO=1 node scripts/e2e-play.mjs
node scripts/year-transition.mjs
node scripts/audio-offsets.mjs
node scripts/audio-render.mjs
node scripts/live-show.mjs
node scripts/final-shots.mjs
```

- `live-show.mjs` 实播整场并记录画面与 AudioContext 时间。加 `RECORD=1` 可导出无控件的 720×1280 连续 JPEG 和时间戳。合成时按 `timing.json` 的 `stamps` 排序，文件编号对应原数组下标，帧可能乱序送达。`audio-render.mjs` 将相同的事件表离线合成为双声道 WAV，并检查过载和三次爆点。
- 在另一终端用 `npm run preview -- --host 127.0.0.1 --outDir "$DEV_ARTIFACT_DIR/dist"` 启动本地构建，执行 `node scripts/prod-check.mjs` 检查离线刷新。实播和时钟脚本可用 `EMBER_BASE=http://127.0.0.1:5274` 指定这个构建。
- 本机 Chrome 回归覆盖 53 周、13 个播放起点、礼物回读、自由互动和同浏览器双页共振。设置 `LOCAL_DUO=1` 会隔离外部 WebSocket，双页靠 BroadcastChannel 通信。公共网络双机、手机扬声器、真机帧率和微信内置浏览器仍待单独验证。

### 重制前的九轮静帧评审

由 Codex CLI（`gpt-6.1-terra`，低推理强度）担任视觉评审，每轮看 9–10 张 390×844 浏览器静帧并给出六维分数（A 震撼 / B 构图色彩 / C 物理体量 / D 文字 UI / E 周历叙事 / F 原创性）、逐图痛点与 ROI 排序建议；落地高 ROI 改动后再进入下一轮。9 轮总分：**68 → 74 → 78 → 82 → 84 → 86 → 77\* → 80 → 82**（\*R7 评审注明重新标定分制，与 R6 不可直接比较）。

- 各轮反馈、具体落地改动与未闭环方向：见 [`docs/codex-eval.md`](docs/codex-eval.md)；每轮评审原文保存在 `docs/evals/eval_r1.txt` … `eval_r9.txt`。
- 可重现：`node scripts/eval-shots.mjs <label>` 按固定时间点抓取 16 张静帧（工作区 `.shots/`，已 gitignore），压缩后交给 Codex；`scripts/final-shots.mjs` 抓取 README 采用的 13 张正式截图。
- 明确边界：评审只基于静帧，不验证动态节奏、音频听感、完整 53 周内容或事实准确性；本次重制未沿用 R9 的分数。

**已知边界**

- 历史评审在桌面 Chrome（macOS，390×844 视口 + 2x DPR，Metal WebGL）完成；那一轮未在真机上实测，也未在微信内置浏览器中实测。Codex 评审基于静帧，自适应分辨率、DPR 上限与低内存档位是为它们准备的，但真机帧率/音频解锁/震动仍需一次真机验收。
- 自动化覆盖声音调度、旁白时长、爆点与削波检测。扬声器和耳机的实际听感需要分别试听。
- 双人同屏依赖公共 MQTT broker（emqx / hivemq）；若两者都不可达则退化为同设备 BroadcastChannel。生产活动建议替换为自建 WSS MQTT。
- 含 3 张照片的专属链接约 12–16 KB（微信内复制可能被截断，建议用系统分享或只送 1–2 张照片 / 纯文字）。
- 静态托管没有短链/云端存储：链接本身就是数据，换域名后旧链接仍指向旧域名页面（页面为静态文件，重新部署到原域即可）。

---

## 部署与更新

用 Node.js 22.12+ 运行 `npm ci` 和 `npm run build`，只把 `dist/` 部署到 HTTPS 站点根目录。Netlify 的构建配置在 `netlify.toml`。本次通过 CLI 上传已验收的构建，后续发版需另行部署。

首次联网加载完整后，Service Worker 校验并缓存入口、脚本、样式、字体、十二张场景图、摄影说明、三段配乐和 32 句旁白。不要让托管平台改写打包后的 HTML。用 `EMBER_BASE=https://epoch-2027.netlify.app node scripts/prod-check.mjs` 验证线上环境。该脚本会清除浏览器 HTTP 缓存，断网后重新打开页面，检查是否能解码旁白并播放。

## 开源借鉴与致谢

年轮参考 [COBE](https://github.com/shuding/cobe) 把动态图形与可交互标记分开的思路，保留独立的 HTML 字幕与按钮。[three.quarks](https://github.com/Alchemist0823/three.quarks) 的批处理和拖尾适合大量烟花。这个项目已经有 WebGL2 粒子和余辉通道，沿用它们，省下额外引擎的加载开销。

本项目为原创实现（自研 WebGL2 引擎，未直接拷贝第三方代码），在理念与验证过的做法上受益于以下开源作品：

- [zwxll/galaxy-christmas-tree](https://github.com/zwxll/galaxy-christmas-tree)（作者 Vvxxx1223）—— 手机端 1/4 分辨率 3-Pass HDR Bloom、3D 流金照片星环、粒子文字与轻量手势/音频架构的验证；
- [Alchemist0823/three.quarks](https://github.com/Alchemist0823/three.quarks) —— Ribbon Trail 拖尾与 JSON 驱动 VFX 的思路；
- [danlex/particles](https://github.com/danlex/particles)、[PSCactux/webgl-shader-lab](https://github.com/PSCactux/webgl-shader-lab)、[chrismaldona2/tsl-morphing-particles](https://github.com/chrismaldona2/tsl-morphing-particles) —— GPU DataArrayTexture 形态变形、Curl Noise、Starfield Warp 与吸引子的前沿写法参考；
- [paveldogreat/WebGL-Fluid-Simulation](https://github.com/paveldogreat/WebGL-Fluid-Simulation) —— 半拉格朗日 Navier–Stokes 流体求解器的经典结构（本项目以自写 shader 实现并改为墨烟渲染）；
- [shuding/cobe](https://github.com/shuding/cobe) —— 超轻量地月/球体组件的启发；
- [robotshell/lz-string](https://github.com/pieroxy/lz-string)（MIT）与 [kazuhikoarase/qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)（MIT）—— 链接压缩与二维码；
- 字体：Bodoni Moda、Cormorant Garamond（SIL OFL 1.1）。

## License

[MIT](LICENSE)
