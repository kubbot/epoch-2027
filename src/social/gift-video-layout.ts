import { locale } from '../i18n/locale';
import { smoothstep } from '../engine/math';
import type { GiftData } from './gift';

// All positions are in a 720 x 1280 portrait. The waterfront occupies the
// bottom quarter, where a message would be hard to read against the towers.
const display = '"Bodoni Moda", Didot, Georgia, serif';
const serif = '"Cormorant Garamond", "Songti SC", "Hiragino Mincho ProN", "Noto Serif CJK SC", serif';
const segments = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(locale) : undefined;
const punctuation = /^[，。、！？：；）》」』】,.:;!?]/;
const latin = /[a-zA-Z0-9'’]/;

// Find the largest size that fits. Among breaks with the same line count,
// balance line widths and prefer a pause in the sentence. In particular,
// avoid leaving a couple of lone characters on the last line of a wish.
export function fitGiftText(text: string, size: number, rows: number,
  measure: (value: string, size: number) => number, width = 598) {
  const glyphs = segments ? Array.from(segments.segment(text), s => s.segment) : Array.from(text);
  for (; size >= 14; size -= 2) {
    if (measure(text, size) <= width) return { size, lines: [text] };
    let starts = new Map<number, { cost: number; lines: string[] }>([[0, { cost: 0, lines: [] }]]);
    for (let row = 0; row < rows && starts.size; row++) {
      const ends = new Map<number, { cost: number; lines: string[] }>();
      for (const [start, prior] of starts) {
        let line = '';
        for (let end = start + 1; end <= glyphs.length; end++) {
          line += glyphs[end - 1];
          const advance = measure(line, size);
          if (advance > width) break;
          let next = end;
          while (glyphs[next] === ' ') next++;
          if (glyphs[end - 1] === ' ') continue;
          // At a small size allow even a single long unbroken identifier.
          const forced = punctuation.test(glyphs[next] ?? '') ||
            (latin.test(glyphs[end - 1]) && latin.test(glyphs[end] ?? ''));
          if (size > 26 && forced) continue;
          const pause = punctuation.test(glyphs[end - 1]);
          const cost = prior.cost + ((width - advance) / size) ** 2 - (pause ? 6 : 0) + (forced ? 1000 : 0);
          if (cost < (ends.get(next)?.cost ?? Infinity))
            ends.set(next, { cost, lines: [...prior.lines, line] });
        }
      }
      const fit = ends.get(glyphs.length);
      if (fit) return { size, lines: fit.lines };
      starts = ends;
    }
  }
  throw new Error('gift-text-overflow');
}

export function createDedication(ctx: CanvasRenderingContext2D, gift: GiftData, photos: HTMLImageElement[]) {
  const [greeting, wish, signature] = {
    zh: ['新年快乐', '愿新岁，光向你而来', gift.sender ?? ''],
    en: ['Happy New Year', 'May the new year bring you light', 'From ' + gift.sender],
    ja: ['あけましておめでとう', '新しい年に、光が届きますように', gift.sender + ' より'],
  }[locale];
  const fit = (text: string, size: number, rows: number) => fitGiftText(text, size, rows,
    (value, px) => {
      ctx.font = '500 ' + px + 'px ' + serif;
      return ctx.measureText(value).width;
    });
  const name = fit(gift.name || greeting, 130, 2);
  const message = fit(gift.blessing || wish, 62, 5);
  const author = gift.sender ? fit(signature, 40, 1) : null;
  const greetingLine = fit(greeting, 46, 1);
  const gold = '#ffd79d', pearl = '#fff5dc';

  function text(value: string, y: number, size: number, family: string, color: string | CanvasGradient) {
    ctx.save();
    ctx.font = '500 ' + size + 'px ' + family;
    ctx.fillStyle = color;
    ctx.shadowColor = 'rgba(0, 0, 10, .95)';
    ctx.shadowBlur = size * .21;
    ctx.fillText(value, 360, y, 620);
    ctx.restore();
  }
  function block(type: typeof name, y: number, color: string | CanvasGradient) {
    type.lines.forEach((line, i) => text(line,
      y + (i - (type.lines.length - 1) * .5) * type.size * 1.36, type.size, serif, color));
  }
  function shade(y: number, radius: number) {
    const ink = ctx.createRadialGradient(360, y, 0, 360, y, radius);
    ink.addColorStop(0, 'rgba(1,4,13,.7)');
    ink.addColorStop(.62, 'rgba(1,4,13,.42)');
    ink.addColorStop(1, 'rgba(1,4,13,0)');
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, 720, 1280);
  }
  // Only the edge catches the moving light. Do not warp or recolor the photo.
  function portrait(progress: number) {
    const x = 360 + 18 * Math.sin((progress - .5) * 1.7);
    const y = 332 - 13 * progress;
    const r = 98 + 7 * progress;
    const position = progress * photos.length;
    const index = Math.min(Math.floor(position), photos.length - 1);
    function draw(photo: HTMLImageElement) {
      const side = Math.min(photo.naturalWidth, photo.naturalHeight);
      ctx.drawImage(photo, (photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2,
        side, side, -r, -r, 2 * r, 2 * r);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();
    draw(photos[index]);
    const fade = smoothstep(1 - .3 * photos.length / 7.32, 1, position - index);
    if (fade && photos[index + 1]) {
      ctx.globalAlpha *= fade;
      draw(photos[index + 1]);
    }
    ctx.restore();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.75;
    ctx.stroke();
    const theta = progress * 2.7 - 2.35;
    ctx.translate(r * Math.cos(theta), r * Math.sin(theta));
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 29);
    light.addColorStop(0, pearl);
    light.addColorStop(.14, '#ffc379ae');
    light.addColorStop(1, '#ef963900');
    ctx.fillStyle = light;
    ctx.fillRect(-29, -29, 58, 58);
    ctx.restore();
  }
  return (t: number) => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const opening = 1 - smoothstep(2.22, 2.94, t);
    if (opening > 0) {
      ctx.globalAlpha = opening;
      const y = 553 - 18 * smoothstep(0, 2.94, t);
      const half = name.size * (.5 + .68 * (name.lines.length - 1));
      shade(y, 490);
      text('2027', y - half - 86, 55, display, gold);
      const shine = ctx.createLinearGradient(0, y - half, 0, y + half);
      shine.addColorStop(0, '#ffe3ad');
      shine.addColorStop(.25 + .48 * smoothstep(0, 2.94, t), '#fffdf7');
      shine.addColorStop(1, '#ffcf8d');
      block(name, y, shine);
      if (gift.name && gift.name !== greeting) block(greetingLine, y + half + 76, pearl);
    }
    const reveal = smoothstep(2.78, 3.48, t);
    const reading = reveal * (1 - smoothstep(9.35, 10.1, t));
    if (reading > 0) {
      ctx.globalAlpha = reading;
      const y = (photos.length ? 636 : 537) + 21 * (1 - reveal);
      shade(y, 490);
      if (photos.length) portrait((t - 2.78) / 7.32);
      block(message, y, pearl);
      if (author) {
        ctx.globalAlpha = reading * smoothstep(4.2, 4.95, t);
        block(author, y + message.lines.length * message.size * .68 + 70, gold);
      }
    }
    const close = smoothstep(10.15, 10.93, t);
    if (close > 0) {
      ctx.globalAlpha = close;
      shade(681, 378);
      text('2027', 676, 168, display, pearl);
      block(greetingLine, 801, gold);
    }
    if (t > 12.34) {
      ctx.globalAlpha = smoothstep(12.34, 12.8, t);
      ctx.fillStyle = '#02040a';
      ctx.fillRect(0, 0, 720, 1280);
    }
    ctx.restore();
  };
}
