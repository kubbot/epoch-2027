<p align="center"><b>English</b>　 · 　<a href="README.zh-CN.md">中文</a>　 · 　<a href="README.ja.md">日本語</a></p>

<a href="https://epoch-2027.netlify.app/en.html"><img width="100%" src="docs/gallery/harbour.jpg" alt="EPOCH 2027 · Victoria Harbour, Hong Kong. Gold fireworks over the water."></a>

<h1 align="center">A letter to humanity, written in fireworks</h1>
<p align="center">
  <a href="https://epoch-2027.netlify.app/en.html"><strong>▶　Watch the film　03:40</strong></a>
  　·　<a href="https://epoch-2027.netlify.app/first-light.mp4">Trailer　00:30</a>
</p>
<p align="center"><sub>JARVIS narrates in English · On-screen text in three languages</sub></p>

> “Forty minutes without a signal. I kept listening. Then, from behind the Moon, a human voice came back.”　— JARVIS

A marathon clock stops at **1:59:30**. Eleven seconds later, a second runner breaks two hours. On Everest, a climber who first summited at 24 returns at 56. At midnight, the person waiting to hear from you might be a single tap away.

CUBXXW’s AI narrator, JARVIS, looks back at twelve moments from 2026 and imagines what 2027 might bring. When the film ends, the harbour stays open. Tap anywhere in the sky to launch a firework.

<p align="center">
  <img width="24%" src="docs/gallery/fuji.jpg" alt="Mount Fuji">
  <img width="24%" src="docs/gallery/icefall.jpg" alt="Khumbu Icefall">
  <img width="24%" src="docs/gallery/moon.jpg" alt="Lunar flyby">
  <img width="24%" src="docs/gallery/victoria.jpg" alt="Victoria Harbour">
</p>
<p align="center"><sub>Mount Fuji　 / 　Khumbu Icefall　 / 　Lunar flyby　 / 　Victoria Harbour</sub></p>

## Make the last scene yours

Watch vertically with sound. Tap the screen to bring back the chapters. Hold the small line under a month to pause and read a second story. Release to keep watching.

[Send fireworks to someone you love](https://epoch-2027.netlify.app/en.html?gift=1). Add a name or a wish, then choose **Preview & share**. Their link opens directly on the harbour, muted. Tap for sound or tap the dedication to share it or start a fresh one.

**Fireworks at midnight, just us?** Enable the shared countdown, send the link and preview your gift. Your friend can opt in. Once both of you accept, a three-second countdown leads into the replay. Both can launch shells in free play. The page does not wait for local midnight.

On supported browsers, **Make a video** renders 12.8 seconds of portrait fireworks with music on your device. Download the MP4 or WebM, or share the file through the system picker. Video works well for photos because some chats cut long links short.

Anyone with the link or file can see the names, message and photos. Share privately. The optional public relay carries anonymous playback status, invitations and launch gestures.

## Behind the film

Each firework is simulated in WebGL 2. The score, 32 spoken lines and seven chapters share a clock. The summit sequence cuts between two photographs taken years apart. Listen for the moment the fireworks fall silent.

The [monthly notes](docs/months.md) and [53-week calendar](docs/calendar-sources.md) link the numbers to their sources. The 2027 eclipse is a forecast. JARVIS’s other glimpses of next year are possibilities.

[Film credits](https://epoch-2027.netlify.app/photography-en.html)　·　[Subtitles](docs/subtitles)　·　[Export a film](docs/production.md)　·　[Contribute](CONTRIBUTING.md)

## Run locally

Use Node.js 22.13+ and a WebGL 2 browser. No account or API key is required. Type a wish after the finale to design a shell locally.

```sh
git clone https://github.com/kubbot/epoch-2027.git
cd epoch-2027
npm ci
npm run dev
```

[中文](http://localhost:5273/)　·　[English](http://localhost:5273/?lang=en)　·　[日本語](http://localhost:5273/?lang=ja)

Build with `npm run build` and serve `dist/` over HTTPS. The three static entry points are `index.html`, `en.html` and `ja.html`. After a complete first load, the interactive film works offline.

## Licenses

Code and documentation are [MIT](LICENSE). Original art and sound are CC BY 4.0 where CUBXXW can license them. City photography is CC BY 2.0. Everest photographs and their adaptations are CC BY-SA 4.0. Fonts are SIL OFL 1.1. Keep the [credits, licenses and change notices](THIRD_PARTY_NOTICES.md) with your edition.
