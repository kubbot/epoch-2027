# EPOCH 2027 · Licenses and credits

The [MIT license](LICENSE) covers the project's software and accompanying documentation. The [live show](https://epoch-2027.netlify.app/) also distributes fonts, photographs, artwork and audio. Use the terms below for those files, including when they appear in screenshots, previews or exported films.

## Original artwork and audio

CUBXXW licenses its original artwork and audio for EPOCH 2027 under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) ([full text](docs/licenses/CC-BY-4.0.txt)). This grant extends only to the rights CUBXXW owns and can license.

| Files under `src/assets/` | Content | Production |
| --- | --- | --- |
| `views/victoria.webp`, `views/fuji.webp` | Victoria Harbour with a red sail and the lake below Mount Fuji | Generated with ImageGen |
| `letter/00.mp3` through `letter/31.mp3` | JARVIS's English narration | Synthesized with Sound |
| `orchestra/rise.mp3`, `orchestra/orbit.mp3`, `orchestra/midnight.mp3` | Three orchestral movements | Generated with Sound |
| `gift/finale.m4a` | 12.8-second instrumental excerpt from the midnight movement with the show’s procedural launch, burst and crackle effects | Sound and EPOCH audio engine |

Credit these files as **[EPOCH 2027](https://github.com/kubbot/epoch-2027) by CUBXXW · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)** and identify any changes you make. Photos and messages added by viewers to personal gifts remain outside this grant.

## Photographs

The following files are in `src/assets/views/`. The project resized or re-encoded the photographs as WebP. During playback the renderer reframes, pans and zooms, adjusts light and color, and adds effects such as fireworks, reflections and drifting snow. The photographs span different years and places. Dates in the narration refer to the events being discussed.

### City fireworks · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)

| File | Work and source | Photographer |
| --- | --- | --- |
| `hk-gold.webp` | [Firework performance](https://commons.wikimedia.org/wiki/File:Firework_performance.jpg) | Dennis Wong |
| `hk-bloom.webp` | [Hong Kong firework show](https://commons.wikimedia.org/wiki/File:Hong_Kong_firework_show.jpg) | Dennis Wong |
| `hk-red.webp` | [Victoria Harbour Fireworks Display](https://commons.wikimedia.org/wiki/File:Victoria_Harbour_Fireworks_Display_%286834868007%29.jpg) | Michael Elleray |
| `tokyo.webp` | [Sumida River Fireworks Festival](https://www.flickr.com/photos/yoshikazut/14746081631/) · [Commons record](https://commons.wikimedia.org/wiki/File:Sumida_River_Fireworks_Festival_-_Flickr_-_Yoshikazu_TAKADA.jpg) | Yoshikazu TAKADA |
| `london.webp` | [London Eye - New Year 2020 Fireworks](https://www.flickr.com/photos/sergejf/49820017047/) · [Commons record](https://commons.wikimedia.org/wiki/File:London_Eye_-_New_Year_2020_Fireworks.jpg) | sergejf |
| `singapore.webp` | [SG50](https://www.flickr.com/photos/evobenny/19827940314/) · [Commons record](https://commons.wikimedia.org/wiki/File:Fireworks_near_Marina_Bay_Sands%2C_Singapore%3B_August_2015_%2802%29.jpg) | Benny Ang |
| `sydney.webp` | [sydney habour bridge & opera house fireworks new year eve 2008](https://www.flickr.com/photos/linh_rom/3356798888/) · [Commons record](https://commons.wikimedia.org/wiki/File:Sydney_habour_bridge_%26_opera_house_fireworks_new_year_eve_2008.jpg) | Linh_rOm |

The social preview (`public/og.jpg`) and `docs/gallery/harbour.jpg` are captures of Dennis Wong's *Firework performance* with a new crop, shading, type and additional fireworks. The same photo credit applies. Gallery views of Mount Fuji and Victoria Harbour with a red sail use the original scenes above. The Moon is rendered in WebGL. The [CC BY 2.0 license text](docs/licenses/CC-BY-2.0.txt) is included from the [SPDX License List](https://github.com/spdx/license-list-data/blob/main/text/CC-BY-2.0.txt).

### Everest · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

| File | Work and source | Photographer | Date taken |
| --- | --- | --- | --- |
| `ladder.webp` | [Climbers crossing ladders in the Khumbu Icefall](https://commons.wikimedia.org/wiki/File:Climbers_crossing_ladders_in_the_Khumbu_Icefall.jpg) | AngeliSherpa | 16 May 2026 |
| `ridge.webp` | [Hillary Step near Everest top](https://commons.wikimedia.org/wiki/File:Hillary_Step_near_Everest_top.jpg) | Debasish biswas kolkata | 17 May 2010 |

In 2020, Ortisa cropped the second photograph and removed its watermark. This project uses that Wikimedia Commons revision. The climbers illustrate the route. Neither source identifies the record holder mentioned in the show.

Both photographs and the project's adaptations of these two scenes (including `docs/gallery/icefall.jpg` and the Everest shot in `public/first-light.mp4`) are shared under [CC BY-SA 4.0](docs/licenses/CC-BY-SA-4.0.txt). When sharing further adaptations, retain credits and change notices and follow the license's ShareAlike terms.

For a screening or video export, include the relevant titles, names, source and license links, and changes in the credits or accompanying description. The show's [English photo credits](https://epoch-2027.netlify.app/photography-en.html) are also available in `public/photography-en.html`.

## Fonts

The seven WOFF2 files in `src/assets/fonts/` use the SIL Open Font License 1.1. Keep the copyright notice and the license with each font family you distribute. Other font names in the stylesheet refer to fonts on the viewer's device.

| Family and files | Copyright | License |
| --- | --- | --- |
| [Bodoni Moda](https://github.com/indestructible-type/Bodoni) 2.005 · `BodoniModa-*.woff2` | Copyright 2020 The Bodoni Moda Project Authors | [Included OFL](docs/licenses/bodoni-moda-OFL.txt) · [Google Fonts source](https://github.com/google/fonts/blob/main/ofl/bodonimoda/OFL.txt) |
| [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) 4.001 · `CormorantGaramond-*.woff2` | Copyright 2015 The Cormorant Project Authors | [Included OFL](docs/licenses/cormorant-garamond-OFL.txt) · [Google Fonts source](https://github.com/google/fonts/blob/main/ofl/cormorantgaramond/OFL.txt) |

## Software

| Component | Use | Notice |
| --- | --- | --- |
| [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8) | MP4 and WebM encoding and muxing, unmodified | Vanilagy · [MPL 2.0](docs/licenses/mediabunny-MPL.txt) · [source](https://github.com/Vanilagy/mediabunny/tree/v1.66.8) |
| [lz-string 1.5.0](https://github.com/pieroxy/lz-string/tree/1.5.0) | Gift link compression | Copyright (c) 2013 pieroxy · [MIT](docs/licenses/lz-string-MIT.txt) |
| [qrcode-generator 2.0.4](https://github.com/kazuhikoarase/qrcode-generator) | QR codes for gift links | Copyright (c) 2009 Kazuhiko Arase · [MIT](docs/licenses/qrcode-generator-MIT.txt) |
| [WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) | Reference for the fluid solver and smoke shaders | Copyright (c) 2017 Pavel Dobryakov · [MIT](docs/licenses/webgl-fluid-simulation-MIT.txt) |

The `lz-string` 1.5.0 package metadata and [package license](https://github.com/pieroxy/lz-string/blob/1.5.0/LICENSE) specify MIT. Its JavaScript source header also references [WTFPL version 2](http://www.wtfpl.net/). The package's MIT notice is included here. QR Code is a registered trademark of DENSO WAVE INCORPORATED.

The browser bundle can include small helpers emitted by [Vite](https://github.com/vitejs/vite) and [Rolldown](https://github.com/rolldown/rolldown). The [build helper notices](docs/licenses/build-helpers-MIT.txt) include their MIT terms and the Rollup and esbuild notices from Rolldown's distribution.
