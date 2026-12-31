import { tr } from '../i18n/ui';
import { nativeShare, type GiftData } from '../social/gift';

export const videoPanel = `
  <section id="video-actions">
    <button type="button" class="btn-ghost wide" id="btn-video">${tr('制作竖屏视频')} · 9∶16</button>
    <div id="video-making" hidden>
      <progress id="video-progress" max="100" value="0"></progress>
      <output id="video-pct"></output>
      <button id="btn-cancel-video">${tr('取消')}</button>
    </div>
    <div class="result-actions" id="video-ready" hidden>
      <a class="btn-primary" id="download-video">${tr('保存视频')}</a>
      <button class="btn-ghost" id="btn-share-video">${tr('分享视频')}</button>
    </div>
    <p role="status" id="video-note" hidden></p>
  </section>`;

// The prepared File is scoped to this gift. Saving/sharing must be a fresh
// gesture, even when encoding finishes almost instantly.
export class VideoActions {
  private controller?: AbortController;
  private file?: File;
  private url = '';
  private make = document.getElementById('btn-video') as HTMLButtonElement;
  private busy = document.getElementById('video-making')!;
  private ready = document.getElementById('video-ready')!;
  private progress = document.getElementById('video-progress') as HTMLProgressElement;
  private percentage = document.getElementById('video-pct')!;
  private note = document.getElementById('video-note')!;
  private download = document.getElementById('download-video') as HTMLAnchorElement;
  private share = document.getElementById('btn-share-video')!;

  constructor(private gift: () => GiftData | null) {
    this.make.onclick = () => { void this.start(); };
    document.getElementById('btn-cancel-video')!.onclick = () => this.clear();
    this.share.onclick = async () => {
      if (!this.file) return;
      const file = this.file;
      const result = await nativeShare({ files: [file] });
      if (result === 'failed' && this.file === file) this.message(tr('浏览器无法分享此文件，请先保存视频。'));
    };
    window.addEventListener('pagehide', () => this.clear());
  }

  private message(s = '') {
    this.note.textContent = s;
    this.note.hidden = !s;
  }

  clear() {
    this.controller?.abort();
    this.controller = undefined;
    this.file = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
    this.download.removeAttribute('href');
    this.busy.hidden = this.ready.hidden = true;
    this.make.hidden = false;
    this.message();
  }

  private async start() {
    const gift = this.gift();
    if (!gift || this.controller) return;
    const job = this.controller = new AbortController();
    this.busy.hidden = false;
    this.make.hidden = true;
    this.message(tr('只在本机制作，请保持页面打开。'));
    const onProgress = (f: number) => {
      if (this.controller !== job) return;
      this.progress.value = Math.round(f * 100);
      this.percentage.textContent = this.progress.value + '%';
    };
    onProgress(0);
    try {
      const { canRenderGiftVideo, renderGiftVideo } = await import('../social/gift-video');
      if (job.signal.aborted) return;
      if (!canRenderGiftVideo()) {
        this.message(tr('这个浏览器无法制作视频，请复制链接到新版 Safari 或 Chrome。'));
        return;
      }
      const file = await renderGiftVideo(gift, { signal: job.signal, onProgress });
      if (job.signal.aborted) return;
      this.url = URL.createObjectURL(file);
      this.file = file;
      this.download.href = this.url;
      this.download.download = file.name;
      this.download.textContent = tr('保存视频') + ' · ' + (file.type.includes('mp4') ? 'MP4' : 'WebM');
      this.share.hidden = true;
      try { this.share.hidden = !navigator.share || !navigator.canShare?.({ files: [file] }); } catch { /* save works without native share */ }
      this.ready.hidden = false;
      this.message(this.share.hidden ? tr('视频已备好，可以保存到本机再发送。') : '');
    } catch {
      if (!job.signal.aborted) this.message(tr('视频制作失败。请重试，或先分享链接。'));
    } finally {
      if (this.controller === job) {
        this.controller = undefined;
        this.busy.hidden = true;
        this.make.hidden = !!this.file;
      }
    }
  }
}
