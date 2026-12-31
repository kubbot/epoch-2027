import { tr } from '../i18n/ui';
import type { GiftData } from '../social/gift';
import type { DuoSession } from '../social/duo';
import type { Director } from '../show/director';
import { T } from '../show/timeline';

export const giftStage = `
  <div id="gift-stage" hidden>
    <button id="gift-hotspot" aria-label="${tr('分享给朋友或保存视频')}" hidden></button>
    <div id="gift-footer">
      <button id="gift-dedication" aria-haspopup="dialog">
        <strong dir="auto"></strong><span dir="auto"></span><small dir="auto"></small>
      </button>
      <div id="gift-tools">
        <button id="gift-sound" hidden>${tr('开声音')}</button>
        <button id="gift-replay">${tr('再看一次')}</button>
        <button id="gift-share" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/></svg>${tr('分享这场烟花')}</button>
      </div>
    </div>
    <div id="together" hidden>
      <button id="duo-action"></button>
      <button id="duo-cancel" hidden></button>
    </div>
    <dialog id="duo-consent">
      <form method="dialog">
        <p>${tr('通过公共服务同步烟花和播放状态，不传名字、照片或祝福。')}</p>
        <button value="later" class="btn-text" autofocus>${tr('稍后')}</button>
        <button value="join" class="btn-ghost">${tr('加入同屏')}</button>
      </form>
    </dialog>
  </div>`;

export class GiftStage {
  private stage = document.getElementById('gift-stage')!;
  private text = document.getElementById('gift-dedication')!;
  private hit = document.getElementById('gift-hotspot')!;
  private replay = document.getElementById('gift-replay')!;
  private together = document.getElementById('together')!;
  private action = document.getElementById('duo-action') as HTMLButtonElement;
  private cancel = document.getElementById('duo-cancel')!;
  private consent = document.getElementById('duo-consent') as HTMLDialogElement;
  private roomKey = '';
  private current?: GiftData;

  constructor(private duo: DuoSession, room: (id: string) => void, share: () => void, replay: () => void) {
    this.hit.onclick = this.text.onclick = document.getElementById('gift-share')!.onclick = share;
    this.replay.onclick = replay;
    this.consent.onclose = () => {
      if (this.consent.returnValue === 'join' && this.current?.room) room(this.current.room);
      this.consent.returnValue = '';
    };
    this.action.onclick = () => {
      if (!this.duo.connected) this.consent.showModal();
      else if (this.duo.canReplay) this.duo.requestReplay();
    };
    this.cancel.onclick = () => {
      if (this.duo.replayState === 'idle') room('');
      else this.duo.cancelReplay();
    };
  }

  update(d: Director, gift: GiftData, muted: boolean) {
    const show = !!(gift.name || gift.blessing || gift.photos?.length) &&
      d.started && d.phase === 'main' && d.time >= T.finale;
    if (this.stage.hidden === show) this.stage.hidden = !show;
    if (!show) return;
    if (gift !== this.current) {
      this.current = gift;
      this.text.querySelector('strong')!.textContent = gift.name || '';
      this.text.querySelector('span')!.textContent = gift.blessing || tr('这场烟花，送给你');
      this.text.querySelector('small')!.textContent = gift.sender ? '— ' + gift.sender : '';
    }
    // During the particle inscription the canvas itself becomes tappable.
    const inscription = d.time >= 137.8 && d.time < 145.4;
    if (this.hit.hidden === inscription) this.hit.hidden = !inscription;
    if (this.text.hidden !== (d.time >= 137.8)) this.text.hidden = d.time >= 137.8;
    if (this.replay.hidden !== (d.time < 145.4)) this.replay.hidden = d.time < 145.4;
    this.stage.classList.toggle('after', d.freeActive());
    const sound = document.getElementById('gift-sound')!;
    if (sound.hidden === muted) sound.hidden = !muted;
    const duo = this.duo, state = duo.replayState;
    if (this.together.hidden === !!gift.room) this.together.hidden = !gift.room;
    if (!gift.room) return;
    const key = [duo.connected, duo.canReplay, state, duo.replayRemaining].join('|');
    if (this.roomKey === key) return;
    this.roomKey = key;
    this.action.textContent = !duo.connected ? tr('一起看') :
      state === 'countdown' ? String(duo.replayRemaining) :
      state === 'invited' ? tr('对方想和你一起看') :
      state === 'waiting' ? tr('等对方确认') : duo.canReplay ? tr('一起重播') : tr('等对方加入');
    this.action.disabled = duo.connected && (!duo.canReplay || state === 'waiting' || state === 'countdown');
    this.cancel.hidden = !duo.connected;
    this.cancel.textContent = state === 'idle' ? tr('离开同屏') : tr('取消');
  }
}
