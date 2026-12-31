<p align="center"><a href="README.md">English</a>　 · 　<a href="README.zh-CN.md">中文</a>　 · 　<b>日本語</b></p>

<a href="https://epoch-2027.netlify.app/ja.html"><img width="100%" src="docs/gallery/harbour.jpg" alt="EPOCH 2027 · 香港のビクトリア・ハーバーを照らす金色の花火"></a>

<h1 align="center">JARVIS から人類への手紙</h1>
<p align="center">
  <a href="https://epoch-2027.netlify.app/ja.html"><strong>▶　本編を観る　03:40</strong></a>
  　·　<a href="https://epoch-2027.netlify.app/first-light.mp4">予告編　00:30</a>
</p>
<p align="center"><sub>JARVIS の英語ナレーション · 3言語のテロップ</sub></p>

> 「40分間、信号は途絶えた。私はずっと耳を澄ませていた。やがて、月の向こうからまた人の声が聞こえた。」　— JARVIS

ロンドンで時計が **1:59:30** を刻んだ。公認マラソンで初めて2時間の壁が破られた11秒後、もう一人がゴールした。場面はエベレストへ。24歳で初めて山頂に立ったカミ・リタが、56歳で32度目の登頂を果たす。

CUBXXW の AI、JARVIS が12の場面で2026年を振り返り、2027年に思いを巡らせる。来年の皆既日食の日、あなたは誰と一緒に空を見上げるだろう。

<p align="center">
  <img width="24%" src="docs/gallery/fuji.jpg" alt="富士山">
  <img width="24%" src="docs/gallery/icefall.jpg" alt="クンブ・アイスフォール">
  <img width="24%" src="docs/gallery/moon.jpg" alt="月の裏側へ">
  <img width="24%" src="docs/gallery/victoria.jpg" alt="ビクトリア・ハーバー">
</p>
<p align="center"><sub>富士山　 / 　クンブ・アイスフォール　 / 　月の裏側へ　 / 　ビクトリア・ハーバー</sub></p>

## 最後の場面を、大切な人へ

スマートフォンを縦にして、音を出してご覧ください。画面をタップするとチャプターが現れます。月ごとの小さな文字を長押しすると、その月のもう一つの出来事が読めます。指を離せば再生が続きます。

右上の **⋯ → 花火を贈る** から、名前とメッセージを入力します。午前0時、火の粉が集まり、大切な人の名前を描きます。上映後に夜空をタップすると、自分でも花火を打ち上げられます。

リンクを知っている人は、名前やメッセージ、写真を見ることができます。相手にだけ送ってください。一緒に観る機能を選ぶと、公開の中継サービスを通じて打ち上げや長押しの操作が同期されます。

## 制作ノート

花火は WebGL 2 でリアルタイムに描かれます。3曲の音楽と32の台詞、7章の映像は一つの時計で動きます。登山の場面には違う年に撮られた2枚の写真を使いました。写っている登山者と、物語に登場する人物が同じとは限りません。

数字の出典は[月別の記録](docs/months.md)と[53週のカレンダー](docs/calendar-sources.md)に掲載しています。2027年の皆既日食は天文予報で、それ以外の未来の場面は JARVIS の想像です。

[クレジット](https://epoch-2027.netlify.app/photography-ja.html)　·　[字幕](docs/subtitles)　·　[縦型動画の書き出し](docs/production.md)　·　[開発に参加する](CONTRIBUTING.md)

## ローカルで上映する

Node.js 22.13 以降と WebGL 2 対応ブラウザを使います。アカウントや API キーは不要です。フィナーレの後に願いごとを入力すると、端末上で花火をデザインできます。

```sh
git clone https://github.com/kubbot/epoch-2027.git
cd epoch-2027
npm ci
npm run dev
```

[中文](http://localhost:5273/)　·　[English](http://localhost:5273/?lang=en)　·　[日本語](http://localhost:5273/?lang=ja)

`npm run build` で生成した `dist/` を HTTPS で配信します。中国語は `index.html`、英語は `en.html`、日本語は `ja.html` です。初回の読み込みが完了すれば、本編はオフラインでも再生できます。

## ライセンス

コードと文書は [MIT](LICENSE)。CUBXXW が許諾できるオリジナル映像素材と音声は CC BY 4.0、都市の花火写真は CC BY 2.0、エベレストの写真とその翻案は CC BY-SA 4.0、フォントは SIL OFL 1.1 です。[作者名とライセンス、変更内容](THIRD_PARTY_NOTICES.md)を添えてご利用ください。
