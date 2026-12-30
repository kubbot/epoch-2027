# EPOCH 2027 · 把这一年，点成星河

> 一场只为手机 9:16 竖屏而作的跨年 3D 烟花剧场：先用「2026 · 一周一周」把 53 周遭人类共同记忆逐点点亮，再进入六幕 2026 人类史诗，最终坍缩成奇点，炸出 `2027`、收礼人的专属名字与 3D 照片星环——最后在维港级港湾终章的五波总攻之后，把整片夜空交还给你的指尖。

![EPOCH 2027](public/og.jpg)

**在线即作品**：纯静态单页，零后端依赖；专属祝福与照片只编码在链接的 `#` 片段里；支持 PWA 离线重开；零权限纯触控默认可用。

---

## 一眼看完

- **2026 周历 + 六幕史诗 + 终章**（约 3 分 40 秒 / 220 秒，可「直达终章」）：
  0. `2026 · 一周一周` **53 周大事记** —— 53 节点年轮按 ISO 周历一格一周（W01 01.01–01.04 → W53 12.28–12.31，每 13 周一个季度刻度），序章绕行扫亮整圈，随后 53 张周卡片逐周登场（周次、日期、类别徽章、主事件 + 同周其他大事），每周在对应年轮节点放一枚主题烟花：W14 月牙弧、W17 交叉裂星、W24 双螺旋、W29 星旋、W33 空心环、W39 双螺旋、W47 一光日标尺与行进光点、W49 蓝金环；尾声 13 条光轨向中心汇聚并标出「53 / 53 周已点亮」，在 76.14 秒处无缝接入第一幕。自由模式内点「2026 周历」可随时翻阅全部 53 周；
  1. `04 / 2026` **Artemis II 绕月** —— 月球升起、猎户座自由返回轨迹、月背 41 分钟信号黑幕、信号回来后的银蓝礼花；
  2. `06–07 / 2026` **48 队世界杯** —— 粒子组成的 `48`、彩环、双螺旋、蝶影与慢落彩纸，120 BPM 鼓点；
  3. `08 / 2026` **日全食** —— 黑盘遮挡 + 程序化日冕、钻石环、从月球边缘「空心」喷薄而出的香槟金日冕爆发，黑盘始终是纯黑；
  4. `11 / 2026` **旅行者一号 · 一光日** —— 贯穿竖屏的孤寂光束、粒子构成的旅行者号剪影、一光日刻度、曲速星轨；
  5. `2026` **AI × 数学** —— Navier–Stokes 流体墨烟漩涡、DataArrayTexture 三旋臂星系、黎曼临界线与 14 个发光零点星阵；收束、坠入奇点；
  6. `2027` **终章 · 维港港湾** —— 1.2 秒静默后奇点引爆，粒子归位成 `2027`、收礼人姓名与祝福，3D 照片星环开始公转；随后维港天际线（三层街区 + 10 座阶梯塔楼 + 窗灯 + 岸线灯带 + 3 道探照光柱）渐入水面，终章最后 23 秒「港湾总攻」：3 个岸线发射点铺开、低空前排 → 不对称中空扇面 + 远景暗星 → 单枚超大空心金菊 + 超宽环 + 两侧粉金边花 + 近水面小弹 → 暗场呼吸 → 余烬垂柳；文字在主爆前退场、峰值后 2027 先回归、姓名与祝词再分级回归；最后镜头拉远淡出全部文字，把城市与夜空交还给自由模式。
- **真实物理质感的烟花**：GPU 粒子模拟（RGBA32F 纹理 + MRT，49k 槽位环池）——速度/阻力/重力/浮力/解析无散度旋度噪声、黑体辐射降温（炽白 → 琥珀 → 暗红余烬闪烁）、速度拉伸的丝绸长尾 + 屏幕空间 HDR 拖尾积累、12 种 JSON 驱动弹型（牡丹/金菊/柳雨/光环/棕榈/裂星/心焰/星芒/星旋/行星环/双螺旋/蝶影）与多层组合（花蕊、裂星二次爆）。
- **电影化渲染管线**：全 HDR（RGBA16F）世界缓冲；1/4 + 1/8 两级 5-Pass Bloom；**掠射角压缩水面倒影**（整片天空映射进底部水带，随波纹撕裂与衰减，`2027` 与烟花都会在水中重现）；ACES 色调映射、胶片颗粒、极轻色散、暗角与地平线辉光。
- **程序化声场**：完全由 Web Audio 实时合成（无任何外部音频文件）：2026 周历的 12 个月份 pad + 53 周 bell/pluck/kick（第 18 周起加入琶音与 hat，第 36 周起加入 clap/bass，尾声 D 大调抬升并提前把正片 Act1 起的全部配乐排队进同一 AudioContext，实现无缝转场）；正片含 D 小调序幕、世界杯 120 BPM 律动、日全食合唱感长音、旅行者无线电脉冲、AI 幕 100 BPM FM 琶音与上升噪声、终章 D 大调史诗旋律与港湾重击/铜管收束；每一次升空 whoosh、爆炸 sub 冲击、噼啪余响、高频碎光都与画面共用同一条时间线；黑幕与奇点前会真实压低音乐；支持静音与切后台自动暂停。
- **子弹时间 + 震动**：关键爆点触发 0.25–0.45× 慢动作（仅放慢模拟时钟，音乐不掉拍）；支持振动的设备（Android Chrome 等）会在重弹时给出短促触觉反馈。
- **把这场烟花送给重要的人**：填写 TA 的名字、祝福语、署名、最多 3 张合照 → 生成**专属链接**（LZ-String 压缩进 `#g=`，照片在浏览器里压到约 4–7 KB/张并嵌入链接）→ TA 打开后：入口变成「致 {name}」，终章粒子文字换成 TA 的名字与祝福，合照以流金圆形徽章嵌入 3D 星环，水中同步倒影。
- **AI 一句话烟花导演**：离线烟花语言模型把任意一句话确定性地映射为唯一一枚烟花的 JSON 参数（弹型/配色/星数/爆幅/寿命/阻力/重力/湍流/拖尾/碎光/情绪标签/诗意名字），并附导演手记卡片；也可在「AI 导演设置」里接入任意 OpenAI 兼容接口（如 DeepSeek / OpenAI），失败自动回退离线导演。API Key 只存本机。
- **双人同屏 + 共振合体**：打开同一条专属链接的两个人，通过 BroadcastChannel（同浏览器）+ 公共 MQTT over WSS（emqx / hivemq，无需登录）双通道同步：能看到「TA 同屏在线」、彼此的每一枚烟花，以及**两人同时长按蓄满**触发的「共振合体烟花」——双环 + 双螺旋 + 心焰 + 金柳 + 裂星，主粒子字 `2027` 会短暂化为心形，并带专属慢动作。
- **自由模式**：进入后淡出 `2027` / 祝词 / 姓名 / 照片，只留维港天际线、水面与夜空作舞台；轻触任意位置从水面升起一枚烟花并炸在指尖；按住蓄力（0.3–1.25 秒）松开是蓄满大礼花；快速滑动是星旋手势烟花；长按 / 滑动同时会搅动流体余烟；无人操作时约每 1.75 秒自动在两侧与上方放烟花（低空概率 30%）；AI 导演烟花固定在天空上方绽放并在 1.5 秒内静默环境弹；输入框占位「写一句祝福，点亮专属烟花」，建议词聚焦时才出现；可一键重播整场。
- **移动端工程**：无框架（原生 TS + WebGL2 + DOM），gzip 后 JS ≈ 90 KB；三级画质 `?q=high|medium|low`；运行期自适应分辨率（掉帧时自动降至 0.6× 再回升）；WebGL2/浮点 FBO 不可用时给出优雅兜底文案；PWA（service worker）可离线启动。
- **隐私**：零摄像头/麦克风权限、零追踪、零上传。聊天链接之外没有任何后端；名字、祝福、照片、房间号只在 URL 片段里。

---

## 截图

| 入口 · 年轮与空白带 | 2026 周历序章 · 绕行扫亮 53 周 | W14 · Artemis II 与月牙弧 |
| --- | --- | --- |
| ![入口](docs/screenshots/01-entry.jpg) | ![周历序章](docs/screenshots/02-year-intro.jpg) | ![W14](docs/screenshots/03-year-w14.jpg) |

| W47 · 一光日标尺 | 周历尾声 · 53 / 53 周已点亮 | 第一幕 · Artemis II |
| --- | --- | --- |
| ![W47](docs/screenshots/04-year-w47.jpg) | ![周历尾声](docs/screenshots/05-year-outro.jpg) | ![Artemis](docs/screenshots/06-act1-artemis.jpg) |

| 第二幕 · 48 队世界杯 | 第三幕 · 日全食 | 第四幕 · 旅行者一号 |
| --- | --- | --- |
| ![世界杯](docs/screenshots/07-act2-worldcup.jpg) | ![日全食](docs/screenshots/08-act3-eclipse.jpg) | ![旅行者](docs/screenshots/09-act4-voyager.jpg) |

| 第五幕 · AI × 数学 | 终章 · 2027 与维港天际线 | 港湾总攻 · 主爆峰值与三处发射点 |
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
npm test               # vitest：6 个文件 / 32 个单元测试
```

调试 / 验收参数（仅开发使用）：

- `?q=high|medium|low`：强制画质档位（默认 high，低内存设备自动 medium）。
- 全局时间线：`0 – 76.14s` 为 2026 周历章节（序章 3.4s + 53 周 × 1.28s + 尾声），`76.14 – 220.14s` 为正片（旧时钟 legacy = global − 66.14，六幕 10–154 + 终章港湾）。
- `?auto=1&t=<global>`：跳过入口直接播放，例如 `t=0` 从头开始、`t=196.14` 直达终章（legacy 130）、`t=212.74` 直接进入自由模式（legacy 146.6）。
- 控制台 `__ember.seek(<global>)`：确定性快进到任意时刻并冻结（例如 `seek(207.34)` = 终章 2027，`seek(218.88)` = 港湾总攻峰值）；`__ember.start(<global>)` 实播；`__ember.state()` 返回 phase / globalTime / totalDuration / 帧率 / 分辨率 / 房间与礼物状态。

**部署**：`dist/` 为纯静态文件夹，可直接丢到任意静态托管（GitHub Pages / Cloudflare Pages / Vercel / 对象存储）。`base` 已设为 `'./'`，子路径部署无需改配置。

---

## 怎么玩

| 场景 | 操作 | 结果 |
| --- | --- | --- |
| 入口 | 轻触启幕 | 开启声音、从头播放约 3 分 40 秒：2026 周历 53 周 → 六幕 → 终章 | 
| 入口 | 直达 2027 终章 | 只播放终章（global 196.14 起，约 24 秒后进入自由模式） |
| 正片 · 第五幕 | 手指在屏幕上拖动 | 搅动 Navier–Stokes 流体墨烟 |
| 自由模式 | 轻触夜空 | 从水面升起火箭，在指尖位置绽放（轮换 10 种弹型） |
| 自由模式 | 按住 ≥ 0.3s 再松开 | 蓄力：按住越久越大；蓄满（约 1.25s）释放五层合体礼花 |
| 自由模式 | 快速滑动后松手 | 星旋手势烟花 |
| 两人同屏 | 双方同时长按蓄满 | 触发「共振合体烟花」（6.5 秒冷却） |
| 自由模式 | AI 输入框 / 点击灵感签 | 一句话实时编排专属烟花，弹出导演卡片 |
| 自由模式 | 「定制 · 同屏」 | 打开礼物面板，生成可分享的专属链接与二维码 |
| 自由模式 | 「2026 周历」 | 打开 53 周列表：按 12 个月分组，逐周查看日期、类别、主事件与同周其他大事 |

### 2026 · 一周一周

- 数据在 `src/show/year2026.ts`：53 个 ISO 周（W01 01.01–01.04 … W53 12.28–12.31），每条含日期范围、类别（科学 / 太空 / AI / 地球 / 世界 / 体育 / 文化 / 健康）、中文主标题、同周其他大事、弹型与爆幅、是否 major、月末标记。资料按公开报道与 Wikipedia「2026」「2026 in science」条目整理（2026-12 抓取镜像核对）；W47 采用准确表述「AI 辅助证明黎曼猜想」（原文：AI-assisted proof published and formalized in Lean）。
- 演出在 `src/show/director.ts` 的 `buildYearCues / buildYearFrame / stepYear / enterMainFromYear`：年轮 53 节点由 `year_dial.frag.glsl` 绘制（进度弧、当前节点脉冲、类别色、4 个季度分段刻度），每周从避开卡片的发射点升起火箭到对应节点绽放，major 周额外一圈光环，W14/W47 等主题周有专属图形（月牙弧 / 一光日标尺与行进光点）；序章年轮绕行扫亮整圈，尾声 13 条光轨向中心汇聚并标出「53 / 53 周已点亮」。
- 周卡片在 `src/ui/app.ts`（`#yearui`）：大字周次 + 日期 + 类别徽章 + 主事件 + 「同时 · 其他大事」+ 低对比月份水印，卡片左侧带稳定暗区渐变保证 390px 窄屏可读；自由模式内可打开 `#year-sheet` 完整周历（按 12 个月分组）。
- 双时钟：`phase='year'` 使用 0–76.14s 的周历时钟，`phase='main'` 复用旧六幕时钟（10–154s），全局时间 `global = YEAR_DUR + (legacy − 10) = legacy + 66.14`，总时长 220.14s；`TOTAL_DURATION` 与 `CHAPTERS` 驱动 HUD 进度与章节。周历配乐与正片配乐在同一个 AudioContext 中排队，76.14s 处无断点切换。

### 专属链接是怎么工作的

1. 礼物对象 `{name, blessing, sender, photos[], room}` 用 LZ-String 压缩后写入 URL hash：`#g=...`，**不会经过任何服务器**。
2. 合照在本地用 canvas 居中裁成方形，按画质阶梯压缩到 ≤ 6.8 KB 的 JPEG data URL；若链接超过 26,000 字符会自动精简照片数量并在界面提示。
3. 链接长度 ≤ 1150 字符时额外显示二维码；较长（含照片）时提供系统分享 / 一键复制。
4. 打开链接会：替换入口文案为「致 {name}」→ 终章粒子层用同一套字形采样算法生成名字与祝福 → 照片以带流金边框的圆形徽章进入 3D 星环 → 清水中同步出现倒影。
5. 房间号 `room` 也写在链接里，因此**同一条链接的两个人天然进入同一个同屏房间**。

> 链接就是全部数据：请像珍惜祝福一样珍惜它，不要发到公开群；它不会过期，也无法被我们查看。

### AI 烟花导演

- **离线模式（默认、零配置）**：`src/ai/director.ts` 里的「烟花语言」引擎用关键词与情绪特征解析任意中英文句子，再以句子哈希作为随机种子，确定性地生成 `ShellDef`（同一句话 → 同一枚烟花；换一个字 → 换一枚烟花）。支持弹型：牡丹 / 金菊 / 柳雨 / 光环 / 棕榈 / 裂星 / 心焰 / 星芒 / 星旋 / 行星环 / 双螺旋 / 蝶影；支持「慢 / 温柔」「盛大 / 燃」「远方 / 思念」「新年 / 生日 / 求婚 / 浪漫」等节奏与情绪修饰；标题示例：`琥珀柳雨 · 慢版`、`玫瑰心焰 · 盛大`。
- **大模型模式（可选）**：自由模式 →「AI 导演设置」→ 填入任意 OpenAI 兼容的 `Base URL`、`模型`、`API Key`（例如 `https://api.deepseek.com/v1` + `deepseek-chat`，或 `https://api.openai.com/v1` + 任意可用模型）。请求 14 秒超时，任何网络/解析/校验失败都会静默回退到离线导演；Key 仅保存在本机 `localStorage`。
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
│  ├─ year2026.ts          53 个 ISO 周的 2026 大事记数据（类别 / 标题 / also / 弹型 / 节点）
│  ├─ fireworks.ts         12 种弹型的 GPU 粒子发射器 + JSON 参数运行时（含烟雾 / hollow / 慢余烬）
│  ├─ shapes.ts            15 个形态层（尘埃、环、48、2027、姓名、祝福、心、星环、奇点冲击波、旅行者号剪影…）
│  └─ director.ts          总导演：2026 周历 53 周编排 + 六幕正片 + 维港港湾终章 + 相机/子弹时间/流体/自由交互/双人入口
├─ audio/engine.ts         程序化作曲器 + 乐器合成 + SFX + 卷积混响 + 音乐闪避（含 53 周配乐与正片队列衔接）
├─ ai/director.ts          离线烟花语言导演 + 可选 OpenAI 兼容调用
├─ social/
│  ├─ gift.ts              礼物编解码、照片压缩、链接、复制/系统分享
│  ├─ realtime.ts          MQTT over WebSocket 微型客户端 + RoomClient（BC + MQTT 双通道）
│  └─ duo.ts               远端弹型校验、同屏事件、共振状态机
└─ ui/app.ts               入口、HUD、2026 周历 UI 与周历列表、六幕字幕、自由模式、AI 卡片、礼物抽屉、二维码、AI 设置
```

**每帧管线（Renderer）**

1. **拖尾积累（HDR）**：上帧拖尾 × 指数衰减（按真实 dt，软模糊 + 软限幅）→ 叠加本帧 GPU 烟花（速度拉伸的丝绸条带、黑体色温、星辰十字闪）。
2. **世界缓冲**：程序化星野（三层哈希星点 + 银河尘埃；第四幕按星体自身方向拉成径向曲速条纹）→ 2026 年轮（53 节点进度弧 + 季度刻度，加法混合并进入水面倒影）→ 维港天际线（三层街区 + 10 座阶梯塔楼 + 窗灯/岸线灯带/探照光柱，预乘 alpha 并进入水面倒影）→ 不透明天体（球面月球 / 地球 / 日全食黑盘 + 极坐标噪声日冕，预乘 alpha 正确遮挡）→ 流体墨烟 → 多层形态粒子 → 条带 → 拖尾合成 → 旅行者光束 → 爆闪 glow → 照片星环。
3. **Bloom**：1/4 亮部提取（软阈值 1.0 / 软膝 0.32）→ 可分离高斯 H/V → 1/8 下采样 + H/V。
4. **合成**：天空直采（极轻径向色散）+ 水下区域按**掠射角压缩映射**反射整片天空（5 tap 垂直模糊 + 双频波纹 + 衰减 + 雾色 + 地平线辉光）→ ACES 色调映射 → 饱和度/曝光 → 暗角 → 噪点/抖动。

**烟花生命周期**：环池按块上传 5 张纹理（状态 A/B + 3 张属性），更新 shader 一次 MRT 输出位置/速度；渲染 shader 用 `texelFetch` 按实例 id 取样，在顶点阶段沿屏幕速度方向拉伸四边形，碎片阶段由 `vTemp` 计算黑体色（炽白→染色→琥珀→暗红闪烁）、抖动用 `seed` 驱动，发射瞬间叠加 `flash` 辉光与全屏微闪。

**形态形变**：所有 65,536 个形态点按 `texelFetch(sampler2DArray)` 在两层间以「逐粒子阈值 + 收尾包络」混合，混入旋度扰动、整体 `swirl`、`collapse` 奇点吸附与 `breath` 呼吸；名字 / 祝福层用 Canvas 排版采样后热更新到第 9、10 层。`2027` → 心形在共振时实时形变。

---

## 性能、兼容与降级

- **默认要求**：WebGL2 + 可渲染浮点纹理（`EXT_color_buffer_float` 或 `EXT_color_buffer_half_float`）。2020 年后的 iPhone（iOS 15+ Safari）与主流 Android Chrome 均满足；不满足时显示中文提示，不白屏。
- **画质档位**：`high`（DPR≤2，49k 焰火粒子，49k 形态点，流体 112×200 / 染料 256×448）；`medium`（DPR≤1.75，32k / 32k，84×150 / 168×298）；`low`（DPR≤1.25，20k / 20k，64×114 / 112×200）。
- **自适应分辨率**：每 0.75s 统计 fps；连续两次 < 47fps 时以 0.86× 递减内部渲染分辨率（下限 0.6×），连续五次 > 56.5fps 时以 1.07× 回升，3.2s 冷却。UI 始终按 CSS 像素清晰渲染。
- **后台暂停**：页面不可见时暂停演出时钟并挂起 AudioContext，回来后续播，不会出现声画错位。
- **微信 / 贴吧内置浏览器**：全屏 WebGL2 页面可运行；若系统限制了 WebAudio，画面仍完整，入口按钮可手动开声；iOS 无 `navigator.vibrate` 时自动跳过震动。
- **我们不替你做决定**：默认不申请摄像头/麦克风/定位/通知；没有任何埋点请求；唯一的外部网络行为是双人房间的公共 MQTT WebSocket。

---

## 验证记录

| 检查 | 方式 | 结果 |
| --- | --- | --- |
| 类型检查 + 生产构建 | `npm run build`（`tsc --noEmit && vite build`） | 通过；JS 273.3 KB（gzip 90.1 KB）、CSS 25.7 KB（gzip 6.2 KB） |
| 单元测试 | `npm test`（Vitest） | 6 个文件、32 个用例全部通过（礼物编码与注入清洗、AI 导演确定性/映射/边界、MQTT 编解码与分包、远端弹型校验、12 种弹型发射器、双时钟时间线、2026 年 53 周数据完整性） |
| 礼物全流程 E2E | Playwright：入口 → 定制 → 上传合照 → 生成 → 预览（直达终章）→ 新页面打开链接 | 链接 4,698 字符含 1 张合照；预览跳到终章；新页面正确还原名字「小满」/祝福/照片（`photoCount=1`）；零报错 |
| 自由模式 E2E | Playwright：轻触绽放、长按蓄满、AI 输入「金色柳雨，落得慢一点」、打开 2026 周历列表 | 周历列表 53 行；输出 `琥珀柳雨 · 慢版`，卡片与烟花正常；AudioContext running；零报错 |
| 双人同屏 E2E | 同浏览器两个页面打开同一链接 → 互相放烟花 → 同时长按 | 双向在线（公共 MQTT）；对方收到「TA 也放了一枚『牡丹』」；双方同时触发 `fusion`（心形形变 + 合体烟花）；零报错 |
| 全局时间线音频调度 | 从 0 / 40 / 70 / 76.14 / 101.14 / 124.14 / 148.14 / 170.14 / 196.14 / 213.14 / 218.39 / 220.3 秒等 13 个起点分别开演 | 全部零异常、AudioContext running；周历 startYearScore、终章 cadence 与自由模式入口均正常 |
| 周历 → 正片无缝转换 | Playwright 实播：从 0 开演；从年尾前 0.7s 开演并等待 2.6s；直达终章 | 年尾后自动进入 `phase='main'`（legacy 11.9s）、AudioContext running、无报错；直达终章正常 |
| 生产构建 + PWA | `vite preview`：Service Worker 激活、6 项缓存、断网刷新、点击启幕后进入周历 | 离线可完整启动；`phase='year'` 60fps 运行；零报错 |
| Codex 视觉评审（gpt-6.1-terra，9 轮，每轮 9–10 张实机静帧） | 第 1 轮 68 → 第 9 轮 82（R7 起重新标定） | 见下方「Codex 视觉评审」与 [`docs/codex-eval.md`](docs/codex-eval.md)；评审原文在 `docs/evals/` |

### Codex 视觉评审（9 轮，满足 ≥ 6 轮目标）

由 Codex CLI（`gpt-6.1-terra`，低推理强度）担任视觉评审，每轮看 9–10 张 390×844 实机静帧并给出六维分数（A 震撼 / B 构图色彩 / C 物理体量 / D 文字 UI / E 周历叙事 / F 原创性）、逐图痛点与 ROI 排序建议；落地高 ROI 改动后再进入下一轮。9 轮总分：**68 → 74 → 78 → 82 → 84 → 86 → 77\* → 80 → 82**（\*R7 评审注明重新标定分制，与 R6 不可直接比较）。

- 各轮反馈、具体落地改动与未闭环方向：见 [`docs/codex-eval.md`](docs/codex-eval.md)；每轮评审原文保存在 `docs/evals/eval_r1.txt` … `eval_r9.txt`。
- 可重现：`node scripts/eval-shots.mjs <label>` 按固定时间点抓取 16 张静帧（工作区 `.shots/`，已 gitignore），压缩后交给 Codex；`scripts/final-shots.mjs` 抓取 README 采用的 13 张正式截图。
- 明确边界：评审只基于静帧，不验证动态节奏、音频听感、完整 53 周内容或事实准确性；R9 之后只做了两处未再评分的低风险微调（入口年轮放大提亮、尾声汇聚光轨加粗 + 中心亮点）。

**已知边界（坦诚说明）**

- 评审与全部自动化验证均在桌面 Chrome（macOS，390×844 视口 + 2x DPR，Metal WebGL）完成；**尚未在真实 iPhone / Android 手机上实测**，也未在微信内置浏览器中实测。Codex 评审基于静帧，动态节奏、音频与人耳听感仍需录屏/真机验收。自适应分辨率、DPR 上限与低内存档位是为它们准备的，但真机帧率/音频解锁/震动仍需一次真机验收。
- 音频完全程序化合成，自动化只能确认调度无异常、AudioContext 正常，**无法代替人耳听感验收**；音量平衡（音乐 / 爆点 / 混响）可能仍需按真机扬声器与耳机微调。
- 双人同屏依赖公共 MQTT broker（emqx / hivemq）；若两者都不可达则退化为同设备 BroadcastChannel。生产活动建议替换为自建 WSS MQTT。
- 含 3 张照片的专属链接约 12–16 KB（微信内复制可能被截断，建议用系统分享或只送 1–2 张照片 / 纯文字）。
- 静态托管没有短链/云端存储：链接本身就是数据，换域名后旧链接仍指向旧域名页面（页面为静态文件，重新部署到原域即可）。

---

## 开源借鉴与致谢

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
