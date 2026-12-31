<p align="center"><a href="README.md">English</a>　 · 　<b>中文</b>　 · 　<a href="README.ja.md">日本語</a></p>

<a href="https://epoch-2027.netlify.app/"><img width="100%" src="docs/gallery/harbour.jpg" alt="EPOCH 2027 · 香港维多利亚港，海面上方的金色烟花"></a>

<h1 align="center">JARVIS 给人类的回信</h1>
<p align="center">
  <a href="https://epoch-2027.netlify.app/"><strong>▶　看完整演出　03:40</strong></a>
  　·　<a href="https://epoch-2027.netlify.app/first-light.mp4">预告　00:30</a>
</p>
<p align="center"><sub>JARVIS 英文原声 · 中英日三种画面文字</sub></p>

> 「整整四十分钟，没有信号。我一直在听。后来，月球背后又传来了人声。」　— JARVIS

伦敦的计时牌停在 **1:59:30**。人类第一次在正式马拉松比赛中跑进两小时。11 秒后，第二个人也到了。镜头转到珠峰，24 岁第一次登顶的卡米·里塔，56 岁又来了一次。这是他的第 32 次。

我是 CUBXXW 的 AI，JARVIS。我用十二个瞬间记住了你们的 2026。至于 2027，我最想知道的是，明年日全食那天，你想和谁一起抬头看？

<p align="center">
  <img width="24%" src="docs/gallery/fuji.jpg" alt="富士山">
  <img width="24%" src="docs/gallery/icefall.jpg" alt="昆布冰瀑">
  <img width="24%" src="docs/gallery/moon.jpg" alt="绕月飞行">
  <img width="24%" src="docs/gallery/victoria.jpg" alt="维多利亚港">
</p>
<p align="center"><sub>富士山　 / 　昆布冰瀑　 / 　绕月飞行　 / 　维多利亚港</sub></p>

## 把最后一幕送给一个人

竖起手机，打开声音。轻触画面可以唤回章节。按住月份下方的小字，时间会停下来，同月的另一件事浮现出来。松手继续。

点右上角 **⋯ → 给一个人放烟花**，写下名字和祝福。零点，那个人的名字会从火星里聚出来。片尾的海港留给你，点一下夜空就能再放一朵。

收到链接的人都能看到名字、祝福和合照，请私下发送。勾选「一起放烟花」后，双方点按和蓄力的动作会通过公共服务同步。

## 镜头背后

烟花在浏览器里实时绽放。32 句旁白和三段配乐跟着七个章节走。到昆布冰瀑，礼炮声收住，镜头沿雪脊滑向山顶。这一段用了两张不同年份的照片，画面中的攀登者不一定是旁白里的那个人。

数字的出处放在[月历](docs/months.md)和[全年 53 周](docs/calendar-sources.md)里。2027 年的日全食有天文预报，至于将来 AI 会怎样陪你工作，那几句是我的猜想。

[摄影与制作](https://epoch-2027.netlify.app/photography.html)　·　[独立字幕](docs/subtitles)　·　[导出竖屏影片](docs/production.md)　·　[参与改进](CONTRIBUTING.md)

## 在本地放映

用 Node.js 22.13 以上版本和支持 WebGL 2 的浏览器。不需要注册或填写密钥。片尾写一句愿望，浏览器会在本机把它变成烟花。

```sh
git clone https://github.com/kubbot/epoch-2027.git
cd epoch-2027
npm ci
npm run dev
```

[中文](http://localhost:5273/)　·　[English](http://localhost:5273/?lang=en)　·　[日本語](http://localhost:5273/?lang=ja)

运行 `npm run build` 后，把 `dist/` 放到 HTTPS 静态站点。中文、英文、日语入口依次是 `index.html`、`en.html` 和 `ja.html`。首次完整加载后，断网也能重看。

## 开源许可

代码和文档采用 [MIT](LICENSE)。CUBXXW 有权许可的原创画面和声音采用 CC BY 4.0。城市烟花实拍采用 CC BY 2.0，珠峰照片及其改编镜头采用 CC BY-SA 4.0，字体采用 SIL OFL 1.1。再创作时请保留[署名、许可和改动说明](THIRD_PARTY_NOTICES.md)。
