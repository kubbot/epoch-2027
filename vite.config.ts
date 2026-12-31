import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
