import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

// One immutable download for the narration. The three entry points can
// start speaking at once, even while that download is still running.
const folder = new URL('./src/assets/letter/', import.meta.url);
const clips: Buffer[] = [];
let size = 0;
const cues = readdirSync(folder).filter(name => name.endsWith('.mp3')).sort().map((name, i) => {
  if (name !== String(i).padStart(2, '0') + '.mp3') throw new Error('Missing recording ' + i);
  const bytes = readFileSync(new URL(name, folder));
  if ([0, 1, 14, 30].includes(i)) return bytes.toString('base64');
  const start = size;
  size += bytes.length;
  clips.push(bytes);
  return [start, size];
});
const bank = Buffer.concat(clips);
const filename = 'assets/letter-' + createHash('sha256').update(bank).digest('hex').slice(0, 16) + '.bin';

export default defineConfig({
  define: { __LETTER_DATA__: JSON.stringify({ url: './' + filename, cues }) },
  base: './',
  plugins: [{
    name: 'epoch-narration',
    configureServer(server) {
      server.middlewares.use('/' + filename, (_req, res) => {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.end(bank);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: filename, source: bank });
    },
  }, {
    name: 'epoch-offline-shell',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      if (!dir || !bundle['index.html']) throw new Error('Missing application entry');
      const template = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8');
      const paths = [...Object.keys(bundle), 'favicon.svg', 'manifest.webmanifest', 'photography.html'];
      const root = new URL('./', import.meta.url);
      mkdirSync(join(dir, 'docs/licenses'), { recursive: true });
      const notices = readdirSync(new URL('./docs/licenses/', root)).filter(n => n.endsWith('.txt'));
      for (const path of ['LICENSE', 'THIRD_PARTY_NOTICES.md', ...notices.map(n => 'docs/licenses/' + n)]) {
        copyFileSync(new URL(path, root), join(dir, path));
        paths.push(path);
      }
      // Static, shareable editions keep their own preview, offline page and installed app language.
      const index = readFileSync(join(dir, 'index.html'), 'utf8');
      const app = JSON.parse(readFileSync(join(dir, 'manifest.webmanifest'), 'utf8'));
      for (const [lang, heading, description, label] of [
        ['en', 'A letter to humanity from JARVIS', 'In 2026 we ran a marathon in under two hours and flew farther from Earth than ever. Who will you watch the first fireworks of 2027 with?', 'New Year’s fireworks'],
        ['ja', 'JARVIS から人類への手紙', '2026年、人類はマラソンで2時間を切り、地球から最も遠い場所へ飛んだ。2027年最初の花火を、誰と観ますか。', '年越しの花火'],
      ]) {
        const page = lang + '.html', manifest = 'manifest-' + lang + '.webmanifest';
        const html = index.replace('lang="zh-CN"', 'lang="' + lang + '"')
          .replaceAll('JARVIS 给人类的回信', heading)
          .replace(/(description" content=")[^"]+/g, '$1' + description)
          .replace('manifest.webmanifest', manifest).replace('跨年烟花', label);
        writeFileSync(join(dir, page), html);
        writeFileSync(join(dir, manifest), JSON.stringify({ ...app, lang, name: 'EPOCH 2027 · ' + heading, description, start_url: './' + page }));
        paths.push(page, manifest, 'photography-' + lang + '.html');
      }
      const files = paths.filter(path => !path.endsWith('.map')).sort().map(path => {
        const hash = createHash('sha256').update(readFileSync(join(dir, path))).digest('base64');
        return [path === 'index.html' ? './' : path, 'sha256-' + hash];
      });
      const version = createHash('sha256').update(template).update(JSON.stringify(files)).digest('hex').slice(0, 20);
      writeFileSync(join(dir, 'sw.js'), template.replace('/*__SHELL__*/ null', JSON.stringify({ version, files })));
    },
  }],
  server: { host: '0.0.0.0', port: 5273 },
  preview: { host: '0.0.0.0', port: 5273 },
  build: {
    target: 'es2022',
    assetsInlineLimit: 2048,
    chunkSizeWarningLimit: 1200,
  },
});
