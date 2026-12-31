# Inside EPOCH 2027

[Watch in English](https://epoch-2027.netlify.app/en.html) · [看中文版](https://epoch-2027.netlify.app/) · [日本語で観る](https://epoch-2027.netlify.app/ja.html)

## Render your own edition

Install [Node.js](https://nodejs.org/), Chrome, FFmpeg and FFprobe. Run `npm ci` first. Leave `npm run dev` running on port 5273. In a second terminal run `npm run build && npm run preview` on port 5274. Use a third terminal for the export.

```sh
export DEV_ARTIFACT_DIR="$(mktemp -d)"
node scripts/audio-render.mjs
for page in index en ja
do
  node scripts/export-film.mjs --url "http://127.0.0.1:5274/$page.html" \
    --audio "$DEV_ARTIFACT_DIR/score.wav" \
    --out "$DEV_ARTIFACT_DIR/$page.mp4"
done
node scripts/export-film.mjs --url http://127.0.0.1:5274/en.html \
  --trailer --width 720 --crf 21 --audio "$DEV_ARTIFACT_DIR/score.wav" \
  --out "$DEV_ARTIFACT_DIR/first-light.mp4"
```

The [mixer](../scripts/audio-render.mjs) schedules the original score, voice and sound effects in a 48 kHz offline audio context. The [camera](../scripts/export-film.mjs) records lossless browser frames and encodes each segment directly to H.264. Use the same build, options and output path to resume after an interruption. The final assembly copies video packets and encodes the audio once. The default film is 1080 × 1920 at 30 fps. Use `--start 26 --end 32` to inspect the climb.

The separately edited 30-second trailer uses the opening line over three shots, the lunar radio blackout and the final message. It is bundled for browsers without WebGL and linked from the README. It is never downloaded by the offline installer. Copy your trailer to `public/first-light.mp4` before rebuilding to replace it.

The [three SRT files](subtitles) follow all 32 voice cues. On-screen text is shorter and deliberately disappears before the next shot. Keep the [photographer and license credits](../THIRD_PARTY_NOTICES.md) with the rendered film.

## Editing a shot

| Time | What changes | Source |
| --- | --- | --- |
| 00:00 | Opening, twelve months and a lunar epilogue | [Camera and locations](../src/show/locations.ts) · [Monthly events](../src/show/months.ts) |
| 00:26 | The camera follows a ladder, then lifts along the southeast ridge | [Photo sampler](../src/engine/scenery.ts) · [Compositing shader](../src/engine/shaders/composite.frag.glsl) |
| 01:16 | A first-person letter begins. The timebase changes while the soundtrack continues. | [Clock and captions](../src/show/timeline.ts) · [Narration](../src/audio/letter.ts) |
| 03:16 | The harbour fills with gold. The greeting forms out of particles. | [Harbour](../src/show/harbour.ts) · [Particle text](../src/show/shapes.ts) |
| 03:40 | The audience can launch shells and read all 53 weeks | [UI](../src/ui/app.ts) · [Language files](../src/i18n) |

The camera uses a single WebGL texture and pre-decodes the next view. The continuous move between the two archival Everest photographs borrows the idea of depth-dependent motion from [3D Ken Burns](https://github.com/sniklaus/3d-ken-burns) and [DepthFlow](https://github.com/BrokenSource/DepthFlow). Hand-selected foreground regions keep the ridge in frame without a depth model on the viewer’s phone.

A separate HTML layer keeps captions legible and controls accessible. [COBE](https://github.com/shuding/cobe) informed the separation of controls from rendered markers. The [Video.js activity API](https://docs.videojs.com/player#userActive) and [Vidstack control timeout](https://vidstack.io/docs/player/components/display/controls/) inform the quiet interval. A short activity timer fits the existing WebGL clock and lets keyboard focus restore the controls.

## Runtime and validation

To inspect the same shot at different sizes, open `/?q=high`, `/?q=medium` or `/?q=low`, then use `window.__ember.seek(31.2)` in a development console. Time is in seconds from the first frame. The letter starts at 76.14 s, the finale at 196.14 s and free play at 220.14 s. [Browser checks](../CONTRIBUTING.md#check-a-change) cover offline playback and gesture-based audio unlock. `DEV_ARTIFACT_DIR=.shots EMBER_BASE=http://127.0.0.1:5274 node scripts/live-show.mjs` measures a full screening.

The service worker installs a version only after the shell and all listed media pass integrity checks. Serve the built files unchanged over HTTPS and avoid hosting transformations. When forking, replace the absolute sharing URLs in `index.html` and the links in the credits. A deployment is separate from pushing a commit.

Names, photos and text are encoded in the URL fragment by [gift.ts](../src/social/gift.ts). A recipient can decode or forward the entire link. Joining a shared room is optional. The [local director](../src/ai/director.ts) is available offline. If you configure a model, your prompt and API key go to that endpoint for this session.

## Further reading

Our particle trails draw on [three.quarks](https://github.com/Alchemist0823/three.quarks). Existing WebGL passes handle rendering and bloom without an additional engine. Other references include [galaxy-christmas-tree](https://github.com/zwxll/galaxy-christmas-tree), [particles](https://github.com/danlex/particles), [webgl-shader-lab](https://github.com/PSCactux/webgl-shader-lab), [tsl-morphing-particles](https://github.com/chrismaldona2/tsl-morphing-particles) and [WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation). See the [earlier screen tests](codex-eval.md) for the weekly prototype and the [current gallery](gallery) for the film.
