# Contributing to EPOCH 2027

Start with the [live show](https://epoch-2027.netlify.app/). If a scene needs work, a timestamp, viewport size and description of what you saw will help someone else find the same frame.

## Run locally

Use Node.js 22.x and npm to match the deployment environment. We recommend 22.13 or newer in that series. The show needs WebGL 2 and Web Audio. Playback uses local assets and requires no API key.

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open the development server in [English](http://127.0.0.1:5273/?lang=en), [Chinese](http://127.0.0.1:5273/) or [Japanese](http://127.0.0.1:5273/?lang=ja). Tap the start button to enable sound. Try both `?q=high` and `?q=low` when changing shaders. To inspect a moment, run `window.__ember.seek(30)` in the browser console. The argument is seconds from the beginning of the show.

## Check a change

Run the checks from the repository root. To work on one area, use a test path such as `npm test -- tests/locations.test.ts`.

```sh
npm run typecheck
npm test
npm run build
npm run preview -- --host 127.0.0.1
```

The [production preview](http://127.0.0.1:5274/) serves `dist/` with the service worker. A development session alone cannot verify offline playback.

For browser checks, install Google Chrome separately. The scripts use `playwright-core` and the local Chrome channel. Several scripts request the Metal graphics backend on macOS. Run the relevant command in a second terminal while its server is running.

| Change | Server | Check |
| --- | --- | --- |
| Chapters, narration, pause and resume | Development | `node scripts/e2e-letter.mjs` |
| Autoplay, hold to read and replay | Development | `node scripts/e2e-clock.mjs` |
| Gift creation, preview and reopening a link | Development | `LOCAL_DUO=1 node scripts/e2e-gift.mjs` |
| Two participants in separate tabs | Development | `LOCAL_DUO=1 node scripts/e2e-play.mjs` |
| Language switch, gifts, 53 weeks and the trailer fallback | Production preview | `node scripts/e2e-locales.mjs` |
| Production files, first visit and offline reopen | Production preview | `node scripts/prod-check.mjs` |

The two-tab check reads `test-gift.txt` from the gift check. Run them in that order with the same server and output directory. `LOCAL_DUO=1` keeps the room local to the test browser.

If a port changes, set `EMBER_BASE` to the matching server URL for these checks. Set `DEV_ARTIFACT_DIR` to a writable directory to keep screenshots and reports outside the checkout. Use synthetic names and photos for tests. Keep private gift links, room identifiers and API keys out of issues, logs and pull requests.

## Change a scene or add media

- **Timing and facts.** Check `src/show/timeline.ts` for narration cues and `src/show/locations.ts` for camera moves. Cite an original source for a new date, number or claim in [monthly sources](docs/months.md) or [weekly sources](docs/calendar-sources.md). Label projections clearly. Distinguish the date of a photograph from the date of the event it illustrates.
- **Translation.** Keep the dates, units and degree of certainty consistent across languages. Check the corresponding text in `src/i18n/` against the shared cue times. Preview line breaks on a phone-sized screen in each language you change.
- **Attribution.** Include the filename, title, creator, source URL, license and changes for each new asset. For generated media, record the tool, the contributor and which rights the contributor can license. Use material that permits redistribution and adaptation. Keep any required copyright notices, license texts and ShareAlike terms with it.
- **Where credits go.** Update [the notices](THIRD_PARTY_NOTICES.md) and the relevant files in [docs/licenses](docs/licenses/). For media, also update all language versions of `public/photography*.html` and the credits in `scripts/export-film.mjs`. Check that new assets and credits arrive in the production build and remain accessible offline.
- **Review.** Check the transition into and out of the scene on a narrow portrait screen and a wide screen. Look for clipped captions, abrupt flashes and audio drift. Include a short recording or before-and-after frames if they explain a visible change.

## Send a pull request

Keep each pull request focused. Describe the change, why it helps, which checks you ran and any devices or browsers you could not verify. Commit the lockfile with dependency changes. Leave generated builds, recordings, local credentials and test output out of the patch.

Submit code you can share under the project's [MIT license](LICENSE). For media, specify the applicable license in the pull request and preserve the original attribution. See the [file-by-file terms](THIRD_PARTY_NOTICES.md) before adapting an existing scene.
