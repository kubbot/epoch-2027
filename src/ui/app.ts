import { credits, editionUrl, giftBase, languages, locale, type Locale } from '../i18n/locale';
import { tr } from '../i18n/ui';
import { showCopy } from '../i18n/show';
import { MONTH_SPAN, T, CHAPTERS, TOTAL_DURATION, legacyToGlobal, type CaptionCue } from '../show/timeline';
import {
  YEAR_WEEKS, YEAR_CATS, YEAR_DUR, YEAR_INTRO, YEAR_OUTRO_START,
} from '../show/year2026';
import { weeklyCopy } from '../i18n/weeks';
import type { Director } from '../show/director';
import type { AIResult } from '../ai/director';
import { loadLLMConfig, saveLLMConfig } from '../ai/director';
import {
  BLESSING_IDEAS, type GiftData, sanitizeGift, buildGiftLink, compressPhoto, copyText, genRoomId, nativeShare, canNativeShare,
} from '../social/gift';
import qrcode from 'qrcode-generator';
import { giftStage } from './gift-stage';
import { VideoActions, videoPanel } from './video-actions';

const edition = showCopy(locale);
const { months: MONTHS, captions: CAPTIONS } = edition;

export interface UIHandlers {
  onStart: (startAt: number) => void;
  onMuteToggle: () => boolean;
  onAIFire: (prompt: string) => Promise<void>;
  onGiftPreview: (gift: GiftData) => Promise<void>;
  onGiftSave: (gift: GiftData) => Promise<void> | void;
  getCurrentGift: () => GiftData;
}

const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.6 7.6 0 0 1 0 11"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
const CHIP_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/></svg>';

const SUGGESTIONS = [
  tr('金色柳雨，落得慢一点'),
  tr('玫瑰色的心，送给想念的人'),
  tr('冰蓝双螺旋，像极了我们'),
  tr('盛大一点，把整片夜空点燃'),
  tr('远方的人，也能看见吗'),
];

export class UI {
  private root: HTMLElement;
  private entry!: HTMLElement; private hud!: HTMLElement; private captionsEl!: HTMLElement;
  private freeui!: HTMLElement; private sheet!: HTMLElement; private aiSheet!: HTMLElement;
  private toastEl!: HTMLElement;
  private chargeEl!: HTMLElement; private chargeArc!: SVGCircleElement; private chargeLabel!: HTMLElement;
  private bar!: HTMLElement; private ticks: HTMLElement[] = [];
  private duoChips: HTMLElement[] = [];
  private capEl: HTMLElement | null = null;
  private capKey = ''; private capStart = 0; private capEnd = 0; private lastTime = 0; private prevUpdateT = 0;
  private muted = false;
  private entryVisible = true;
  private chapters!: HTMLDialogElement;
  private chapterPending: number | null = null;
  private chapterIndex = -1;
  private playingDirector: Director | null = null;
  private photoSession = 0;
  private freeShown = false;
  private aiCardTimer = 0; private toastTimer = 0; private sheetCloseTimer = 0;
  private formPhotos: string[] = [];
  private generatedGift: GiftData | null = null;
  private generatedLink = '';
  private video!: VideoActions;
  private returnFocus: HTMLElement | null = null;
  private entryGift: GiftData | null = null;
  private entryIsGift = false;
  private yearui!: HTMLElement; private yearHead!: HTMLElement; private yearOutro!: HTMLElement; private yearCard!: HTMLElement;
  private reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private monthNumber!: HTMLElement; private monthUnit!: HTMLElement;
  private monthDate!: HTMLElement; private monthTitle!: HTMLElement;
  private monthDetail!: HTMLElement; private monthExtra!: HTMLElement;
  private readWeek!: HTMLButtonElement;
  private yearDirector: Director | null = null;
  private heldPointer: number | null = null;
  private yearSheet!: HTMLElement; private curMonth = -1; private yearListBuilt = false;

  constructor(root: HTMLElement, private handlers: UIHandlers) {
    this.root = root;
    this.mount();
  }

  // ==================== DOM ====================
  private mount() {
    this.root.innerHTML = `
    <div id="entry" class="entry">
      <a href="?gift=1" id="entry-gift" aria-haspopup="dialog">${CHIP_ICON} ${tr('送烟花')}</a>
      <button id="entry-more" aria-haspopup="dialog" aria-label="${tr('开场选项')}">
        <svg viewBox="0 0 26 10" aria-hidden="true" fill="currentColor">
          <circle cx="4" cy="5" r="1.5"/><circle cx="13" cy="5" r="1.5"/><circle cx="22" cy="5" r="1.5"/>
        </svg>
      </button>
      <div class="entry-body">
        <div class="entry-overline" id="entry-overline">EPOCH</div>
        <h1 class="entry-title" id="entry-title"></h1>
        <p class="entry-sub" id="entry-sub"></p>
        <div class="entry-quote" id="entry-quote" hidden></div>
        <span class="entry-from" id="entry-from" hidden></span>
      </div>
      <div class="entry-cta">
        <button id="btn-start">
          <span class="play-mark"><svg viewBox="0 0 26 26" aria-hidden="true"><path fill="currentColor" d="M7 5.5Q7 3.5 9 4.6L22 12Q23.7 13 22 14L9 21.4Q7 22.5 7 20.5Z"/></svg></span>
          <span>${tr('看烟花')}</span>
        </button>
      </div>
      <dialog id="entry-options" aria-label="${tr('开场选项')}">
        <header><span>EPOCH 2027</span><small>03:40</small>
          <button class="icon-btn" id="entry-sound" aria-label="${tr('开启或关闭声音')}">${ICON_ON}</button>
          <button class="icon-btn" id="options-close" aria-label="${tr('关闭')}" autofocus>✕</button>
        </header>
        <nav class="languages"></nav>
        <button class="choice" id="btn-letter">${tr('听回信')}</button>
        <button class="choice" id="btn-finale">${tr('直达 2027')}</button>
        <button class="choice" id="btn-customize">${tr('给一个人放烟花')}</button>
        <footer><a href="${credits}" target="_blank" rel="noopener">${tr('摄影与创作人员 ↗')}</a>
        <a href="https://github.com/kubbot/epoch-2027" target="_blank" rel="noopener noreferrer">GitHub ↗</a></footer>
      </dialog>
    </div>
    <div id="hud" class="hud" hidden>
      <div class="hud-top">
        <button id="chapters-open" aria-haspopup="dialog" aria-label="${tr('选择章节')}">
          <span class="signal" aria-hidden="true"><i></i></span>
          <span class="hud-brand">JARVIS</span><span id="chapter-title"></span><span class="chevron" aria-hidden="true"></span>
        </button>
        <div class="hud-actions">
          <button class="icon-btn" id="hud-replay" aria-label="${tr('重播整场')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/></svg></button>
          <button class="icon-btn" id="hud-sound" aria-label="${tr('开启或关闭声音')}">${ICON_ON}</button>
        </div>
      </div>
      <div class="hud-progress"><div class="hud-bar" id="hud-bar"></div><div class="hud-ticks" id="hud-ticks"></div></div>
      <div class="duo-chip" id="duo-chip" hidden><i></i><span>${tr('TA 同屏在线')}</span></div>
    </div>

    <dialog id="chapters" aria-label="${tr('选择章节')}">
      <header><span>JARVIS <i>／</i> CUBXXW</span><button id="chapters-close" class="icon-btn" aria-label="${tr('继续播放')}">✕</button></header>
      <h2>${tr('给人类的回信')}</h2>
      <nav id="chapter-list" aria-label="${tr('从这一幕开始')}"></nav>
      <button id="play-free">${tr('去海港放烟花')} <span>↗</span></button>
      <a href="${credits}" id="photo-credits" target="_blank" rel="noopener">${tr('摄影与创作人员 ↗')}</a>
    </dialog>
    <div id="captions" class="captions" aria-live="polite"></div>

    <div id="charge" class="charge" hidden>
      <svg viewBox="0 0 100 100"><circle class="charge-bg" cx="50" cy="50" r="42"/><circle class="charge-arc" id="charge-arc" cx="50" cy="50" r="42"/></svg>
      <div class="charge-label" id="charge-label">${tr('按住蓄力')}</div>
    </div>

    <div id="freeui" class="freeui" hidden>
      <div class="duo-chip free" id="duo-chip-free" hidden><i></i><span>${tr('TA 同屏在线')}</span></div>
      <div class="free-hint" id="free-hint">${tr('轻触夜空 · 放一枚烟花 · 长按蓄力')}</div>
      <div class="ai-card" id="ai-card" hidden>
        <div class="ai-card-tag" id="ai-card-tag">${tr('AI 烟花导演')}</div>
        <div class="ai-card-title" id="ai-card-title"></div>
        <div class="ai-card-note" id="ai-card-note"></div>
        <div class="ai-card-chips" id="ai-card-chips"></div>
      </div>
      <div class="free-bottom">
        <div class="ai-suggest hidden" id="ai-suggest"></div>
        <form class="ai-bar" id="ai-form" autocomplete="off">
          <input id="ai-input" type="text" maxlength="60" placeholder="${tr('写一句你的 2027，我来放烟花')}" enterkeyhint="send" aria-label="${tr('AI 烟花导演输入')}" />
          <button type="button" class="ai-gear" id="btn-ai-settings" aria-label="${tr('AI 导演设置')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>
          <button type="submit" class="ai-send" aria-label="${tr('编排烟花')}">↑</button>
        </form>
        <div class="free-row">
          <button class="mini-btn" id="btn-gift-open">${CHIP_ICON} ${tr('定制 · 同屏')}</button>
          <button class="mini-btn" id="btn-year-list">${tr('2026 周历')}</button>
        </div>
      </div>
    </div>

    ${giftStage}
    <div id="sheet" class="sheet-wrap" hidden>
      <div class="sheet-backdrop" data-close></div>
      <section class="sheet" role="dialog" aria-modal="true" aria-label="${tr('定制专属烟花')}">
        <div class="sheet-grip"></div>
        <header class="sheet-head">
          <div><div class="sheet-overline">A FIREWORK FOR YOU</div><h2 id="gift-title">${tr('把烟花送给你喜欢的人')}</h2></div>
          <button class="icon-btn" data-close aria-label="${tr('关闭')}">✕</button>
        </header>
        <div id="gift-form">
          <div class="sheet-body">
          <label class="field"><span>${tr('TA 的名字')} <em>${tr('会化作终章的粒子文字')}</em></span><input id="g-name" type="text" maxlength="12" placeholder="${tr('例如：小满')}" /></label>
          <div class="field"><span><label for="g-blessing">${tr('祝福语')}</label> <em>${tr('最多 40 字')}</em></span>
            <textarea id="g-blessing" maxlength="40" rows="2" placeholder="${tr('把想说的话写进烟花')}"></textarea>
            <div class="idea-chips" id="blessing-ideas"></div>
          </div>
          <label class="field"><span>${tr('署名')} <em>${tr('选填')}</em></span><input id="g-sender" type="text" maxlength="12" placeholder="${tr('例如：永远爱你的我')}" /></label>
          <div class="field"><span>${tr('合照')} <em>${tr('最多 3 张，会出现在链接和视频里')}</em></span>
            <div class="photo-slots" id="photo-slots"></div>
            <input id="g-photo-input" type="file" accept="image/*" hidden />
          </div>
          <label class="duo-choice"><input id="g-duo" type="checkbox" />${tr('和对方约好，倒数三秒一起看')}</label>
          <div class="sheet-note">${tr('拿到链接的人都能看到名字、祝福和照片。同屏会通过公共服务同步播放状态和烟花动作。')}</div>
          </div>
          <button class="btn-primary" id="btn-generate"><span>${tr('预览与分享')}</span></button>
        </div>
        <div class="sheet-body" id="gift-result" hidden>
          <button id="btn-preview" class="dedication-preview">
            <span class="result-title" dir="auto"></span><span id="result-wish" dir="auto"></span>
            <small>▷　${tr('预览烟花')}</small>
          </button>
          <p class="result-sub" id="result-note"></p>
          <div class="result-actions" id="link-actions">
            <button class="btn-primary" id="btn-share">${tr('分享链接')}</button>
            <button class="btn-ghost" id="btn-copy"><span>${tr('复制链接')}</span></button>
          </div>
          ${videoPanel}
          <div class="share-links">
            <button id="btn-edit">${tr('修改')}</button>
            <button id="btn-new">${tr('我也送一场')}</button>
          </div>
          <details id="link-details">
            <summary></summary>
            <div class="link-box" id="link-box" tabindex="0"></div>
            <div class="link-meta" id="link-meta"></div>
            <div class="qr-wrap" id="qr-wrap" hidden></div>
          </details>
          <nav id="gift-languages" aria-label="${tr('语言')}"></nav>
        </div>
      </section>
    </div>

    <div id="ai-sheet" class="sheet-wrap" hidden>
      <div class="sheet-backdrop" data-ai-close></div>
      <section class="sheet" role="dialog" aria-modal="true" aria-label="${tr('AI 导演设置')}">
        <div class="sheet-grip"></div>
        <header class="sheet-head">
          <div><div class="sheet-overline">AI DIRECTOR</div><h2>${tr('大模型增强（可选）')}</h2></div>
          <button class="icon-btn" data-ai-close aria-label="${tr('关闭')}">✕</button>
        </header>
        <div class="sheet-body">
          <div class="sheet-note">${tr('默认在本机编排烟花。启用后，你写下的祝福和密钥会发往下方接口，请使用可信的服务。刷新后自动恢复离线模式。')}</div>
          <label class="field"><span>${tr('接口地址')} <em>${tr('例如 https://api.deepseek.com/v1')}</em></span><input id="llm-url" type="text" inputmode="url" placeholder="https://api.openai.com/v1" /></label>
          <label class="field"><span>${tr('模型')} <em>${tr('例如 deepseek-chat / gpt-4o-mini')}</em></span><input id="llm-model" type="text" placeholder="${tr('模型名称')}" /></label>
          <label class="field"><span>API Key <em>${tr('仅本次打开有效')}</em></span><input id="llm-key" type="password" placeholder="sk-…" autocomplete="off" /></label>
          <div class="result-actions">
            <button class="btn-primary" id="btn-llm-save" style="flex:1"><span>${tr('保存')}</span></button>
            <button class="btn-ghost" id="btn-llm-clear">${tr('清除')}</button>
          </div>
        </div>
      </section>
    </div>

    <div id="yearui" class="yearui" hidden>
      <div class="year-head" id="year-head">
        <div class="year-count">2026<small> / </small>27</div>
        <div class="year-title">${edition.opening}</div>
        <div class="year-sub">JARVIS　 /　 CUBXXW</div>
      </div>
      <div class="year-card" id="year-card" hidden>
        <div class="month-caption">
          <div class="month-figure">
            <div class="month-number" id="month-number"></div>
            <div class="month-unit" id="month-unit"></div>
            <div class="month-date" id="month-date"></div>
          </div>
          <div class="month-title" id="month-title"></div>
          <div class="month-brief" id="month-brief"></div>
          <div class="month-detail" id="month-detail"></div>
          <div class="month-extra" id="month-extra"></div>
        </div>
        <button class="yc-read" id="yc-read" aria-pressed="false">
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="8" cy="8" r="7"/><path d="M6.2 5v6M9.8 5v6" stroke-width="1.4"/></svg>
          <span>${tr('按住看本月另一件事')}</span><span>${tr('松开继续')}</span>
        </button>
      </div>
      <div class="year-outro" id="year-outro" hidden>
        <div class="yo-overline">04.06 <span>${edition.behind}</span></div>
        <div class="yo-title">${edition.outro}</div>
        <div class="yo-sub">${edition.byline}</div>
      </div>
    </div>

    <div id="year-sheet" class="sheet-wrap" hidden>
      <div class="sheet-backdrop" data-year-close></div>
      <section class="sheet" role="dialog" aria-modal="true" aria-label="${tr('2026 周历')}">
        <div class="sheet-grip"></div>
        <header class="sheet-head">
          <div><div class="sheet-overline">2026 · WEEK BY WEEK</div><h2>${tr('五十三周，人类共同走过的一年')}</h2></div>
          <button class="icon-btn" data-year-close aria-label="${tr('关闭')}">✕</button>
        </header>
        <div class="sheet-body"><div class="sheet-note">${tr('按 ISO 周历回看 2026。每周留下一束光。')}<a class="source-link" href="https://github.com/kubbot/epoch-2027/blob/main/docs/calendar-sources.md" target="_blank" rel="noopener noreferrer">${tr('查看来源 ↗')}</a></div><div class="ylist" id="year-list"></div></div>
      </section>
    </div>

    <div id="toast" class="toast" role="status"></div>
    `;

    const $ = <T extends HTMLElement>(id: string) => this.root.querySelector('#' + id) as T;
    this.entry = $('entry'); this.hud = $('hud'); this.captionsEl = $('captions');
    this.freeui = $('freeui'); this.sheet = $('sheet'); this.aiSheet = $('ai-sheet');
    this.toastEl = $('toast'); this.chargeEl = $('charge'); this.chargeArc = $('charge-arc') as unknown as SVGCircleElement;
    this.yearui = $('yearui'); this.yearHead = $('year-head'); this.yearOutro = $('year-outro'); this.yearCard = $('year-card');
    this.monthDate = $('month-date'); this.monthTitle = $('month-title');
    this.monthNumber = $('month-number'); this.monthUnit = $('month-unit');
    this.monthDetail = $('month-detail'); this.monthExtra = $('month-extra');
    this.readWeek = $<HTMLButtonElement>('yc-read');
    this.bindWeekReader();
    this.yearSheet = $('year-sheet');
    this.yearSheet.querySelectorAll('[data-year-close]').forEach((el) => el.addEventListener('click', () => this.closeYearSheet()));
    this.chargeLabel = $('charge-label'); this.bar = $('hud-bar');
    this.duoChips = [$('duo-chip'), $('duo-chip-free')];

    // HUD ticks
    const ticksEl = $('hud-ticks');
    ticksEl.replaceChildren();
    for (const act of CHAPTERS) {
      const b = document.createElement('b');
      b.style.left = Math.min(100, (act.start / TOTAL_DURATION) * 100) + '%';
      ticksEl.appendChild(b);
      this.ticks.push(b);
    }
    const last = document.createElement('b'); last.style.left = '100%'; ticksEl.appendChild(last);

    // suggestion chips
    const sug = $('ai-suggest');
    for (const s of SUGGESTIONS) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = s;
      b.addEventListener('click', () => { const inp = $<HTMLInputElement>('ai-input'); inp.value = s; void this.submitPrompt(s); });
      sug.appendChild(b);
    }
    // blessing ideas
    const ideas = $('blessing-ideas');
    for (const key of BLESSING_IDEAS) {
      const idea = tr(key);
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = idea;
      b.addEventListener('click', () => {
        $<HTMLTextAreaElement>('g-blessing').value = idea;
        if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      });
      ideas.appendChild(b);
    }

    // sound buttons
    const toggleSound = () => { this.setSound(this.handlers.onMuteToggle()); };
    $('gift-sound').onclick = toggleSound;
    this.video = new VideoActions(() => this.generatedGift);
    $('entry-gift').onclick = (ev) => {
      ev.preventDefault();
      if (this.entryIsGift) this.shareCurrent();
      else this.openGiftSheet({});
    };
    $('entry-title').onclick = $('entry-quote').onclick = () => {
      if (this.entryIsGift) this.shareCurrent();
    };
    $('btn-edit').onclick = () => this.openGiftSheet(this.generatedGift || {});
    $('btn-new').onclick = () => this.openGiftSheet({});
    this.sheet.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') this.closeSheet();
    });
    $('entry-sound').addEventListener('click', (e) => { e.stopPropagation(); toggleSound(); });
    $('hud-sound').addEventListener('click', (e) => { e.stopPropagation(); toggleSound(); });

    const options = $<HTMLDialogElement>('entry-options');
    this.root.querySelector<HTMLAnchorElement>('#entry-gift')!.href = (() => {
      const link = new URL(giftBase());
      link.searchParams.set('gift', '1');
      return link.href;
    })();
    const choices = options.querySelector('nav')!;
    for (const id of Object.keys(languages) as Locale[]) {
      const link = document.createElement('a');
      link.textContent = languages[id];
      link.lang = id;
      link.href = editionUrl(id);
      if (id === locale) link.setAttribute('aria-current', 'page');
      choices.append(link);
    }
    $('entry-more').onclick = () => options.showModal();
    $('options-close').onclick = () => options.close();
    options.onclick = (e) => {
      if (e.target === options && !options.matches(':hover')) options.close();
    };
    // Hide controls, never the film. Pointer or keyboard activity brings them back.
    let timer = 0;
    const reveal = (event?: Event) => {
      // On iOS, exposing unrelated controls under the first touch can turn
      // an intended button activation into a hover-only gesture.
      if (event?.target instanceof Element && event.target.closest('#gift-stage, #sheet')) return;
      this.hud.classList.remove('quiet');
      clearTimeout(timer);
      timer = window.setTimeout(() => this.hud.classList.add('quiet'), 2750);
    };
    for (const event of ['pointerdown','pointermove','keydown','focusin']) {
      window.addEventListener(event, reveal, { passive: true });
    }
    reveal();

    // entry actions
    $('btn-start').addEventListener('click', () => {
      if (this.entryIsGift && this.entryGift) void this.handlers.onGiftPreview(this.entryGift);
      else this.handleStart(0);
    });
    $('btn-finale').addEventListener('click', () => { options.close(); this.handleStart(legacyToGlobal(T.finale)); });
    $('btn-letter').addEventListener('click', () => { options.close(); this.handleStart(YEAR_DUR); });
    this.chapters = $<HTMLDialogElement>('chapters');
    const select = (at: number) => { this.chapterPending = at; this.chapters.close(); };
    CHAPTERS.forEach(({ start }, i) => {
      const button = document.createElement('button');
      const time = document.createElement('time');
      time.textContent = String(Math.floor(start / 60)).padStart(2, '0') + ':' + String(Math.floor(start % 60)).padStart(2, '0');
      button.append(time, edition.chapters[i]);
      if (i === 1 || i === 5) {
        const note = document.createElement('small');
        note.textContent = i === 1 ? tr('回信开始') : tr('畅想 2027');
        button.append(note);
      }
      button.onclick = () => select(start);
      $('chapter-list').appendChild(button);
    });
    $('chapters-open').onclick = () => {
      this.playingDirector?.pause();
      this.chapters.showModal();
      this.chapters.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus();
    };
    $('chapters-close').onclick = () => this.chapters.close();
    $('play-free').onclick = () => select(TOTAL_DURATION);
    this.chapters.onclick = (e) => {
      if (e.target === this.chapters && !this.chapters.matches(':hover')) this.chapters.close();
    };
    this.chapters.onclose = () => {
      if (this.chapterPending !== null) this.handlers.onStart(this.chapterPending);
      else if (!document.hidden) this.playingDirector?.resume();
      this.chapterPending = null;
    };
    $('btn-customize').addEventListener('click', () => { options.close(); this.openGiftSheet(); });

    // AI form
    const form = $<HTMLFormElement>('ai-form');
    const input = $<HTMLInputElement>('ai-input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const p = input.value.trim();
      if (!p) { input.focus(); return; }
      void this.submitPrompt(p);
    });
    input.addEventListener('focus', () => { sug.classList.remove('hidden'); });
    input.addEventListener('blur', () => { window.setTimeout(() => { if (!input.value.trim()) sug.classList.add('hidden'); }, 180); });
    $('btn-gift-open').addEventListener('click', () => this.openGiftSheet({}));
    $('btn-ai-settings').addEventListener('click', () => this.openAISettings());
    const replay = () => { this.freeShown = false; this.freeui.classList.remove('visible'); this.freeui.hidden = true; this.curMonth = -1; this.handlers.onStart(0); };
    $('hud-replay').addEventListener('click', (e) => { e.stopPropagation(); replay(); });
    $('btn-year-list').addEventListener('click', () => this.openYearSheet());

    // sheet close handlers
    this.sheet.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => this.closeSheet()));
    this.aiSheet.querySelectorAll('[data-ai-close]').forEach((el) => el.addEventListener('click', () => this.closeAISheet()));

    // gift form
    const photoInput = $<HTMLInputElement>('g-photo-input');
    photoInput.addEventListener('change', () => {
      const f = photoInput.files && photoInput.files[0];
      photoInput.value = '';
      if (!f) return;
      if (this.formPhotos.length >= 3) { this.toast(tr('最多 3 张合照')); return; }
      const generate = $<HTMLButtonElement>('btn-generate');
      const session = this.photoSession;
      generate.disabled = photoInput.disabled = true;
      compressPhoto(f).then((url) => {
        if (session !== this.photoSession) return;
        this.formPhotos.push(url);
        this.renderPhotoSlots();
      }).catch(() => this.toast(tr('照片读取失败，换一张试试'))).finally(() => {
        if (session === this.photoSession) generate.disabled = photoInput.disabled = false;
      });
    });
    $('btn-generate').addEventListener('click', () => { void this.generateLink(); });
    $('btn-copy').addEventListener('click', () => { void this.copyLink(); });
    $('btn-share').addEventListener('click', () => { void this.shareLink(); });
    $('btn-preview').addEventListener('click', () => { void this.previewGift(); });

    // AI settings
    $('btn-llm-save').addEventListener('click', () => {
      const baseUrl = $<HTMLInputElement>('llm-url').value.trim();
      const model = $<HTMLInputElement>('llm-model').value.trim();
      const apiKey = $<HTMLInputElement>('llm-key').value.trim();
      if (!baseUrl || !model) { saveLLMConfig(null); this.toast(tr('已清空，将使用离线 AI 导演')); this.closeAISheet(); return; }
      saveLLMConfig({ baseUrl, model, apiKey });
      this.toast(tr('本次打开期间使用在线导演'));
      this.closeAISheet();
    });
    $('btn-llm-clear').addEventListener('click', () => {
      saveLLMConfig(null);
      ($<HTMLInputElement>('llm-url')).value = '';
      ($<HTMLInputElement>('llm-model')).value = '';
      ($<HTMLInputElement>('llm-key')).value = '';
      this.toast(tr('已清除大模型设置'));
    });
  }

  // ==================== entry ====================
  renderEntry(gift: GiftData | null, isGift: boolean) {
    this.entryGift = gift; this.entryIsGift = isGift;
    this.root.querySelector('#entry-gift')!.lastChild!.textContent = ' ' + (isGift ? tr('分享这场烟花') : tr('送烟花'));
    const $ = <T extends HTMLElement>(id: string) => this.root.querySelector('#' + id) as T;
    const title = $('entry-title'); const over = $('entry-overline'); const sub = $('entry-sub');
    const quote = $('entry-quote'); const from = $('entry-from'); const fin = $('btn-finale'); const cust = $('btn-customize');
    const hasGift = !!(gift && (gift.name || gift.blessing || (gift.photos && gift.photos.length)));
    this.entry.classList.toggle('gift', hasGift && isGift);
    title.replaceChildren();
    if (hasGift && isGift) {
      over.textContent = gift!.room ? tr('同屏烟花 · 播放时匿名连接公共服务') : tr('2026 → 2027 · 给你的烟花');
      if (gift!.name) {
        const to = document.createElement('div'); to.className = 'entry-to';
        to.appendChild(document.createTextNode(tr('致 ')));
        const span = document.createElement('span'); span.className = 'nm'; span.textContent = gift!.name;
        to.appendChild(span);
        title.appendChild(to);
        const msg = document.createElement('div'); msg.className = 'entry-message';
        msg.appendChild(document.createTextNode(tr('有人把 2027 的第一束光，')));
        msg.appendChild(document.createElement('br'));
        msg.appendChild(document.createTextNode(tr('留给了你')));
        title.appendChild(msg);
      } else {
        const msg = document.createElement('div'); msg.className = 'entry-message';
        msg.appendChild(document.createTextNode(tr('有人把 2027 的第一束光，')));
        msg.appendChild(document.createElement('br'));
        msg.appendChild(document.createTextNode(tr('留给了你')));
        title.appendChild(msg);
      }
      const photoN = gift!.photos?.length || 0;
      sub.textContent = photoN ? `${photoN} ${tr('张合照已入星环')}` : tr('这场烟花，送给你');
      if (gift!.blessing) { quote.hidden = false; quote.textContent = gift!.blessing; } else { quote.hidden = true; }
      if (gift!.sender) { from.hidden = false; from.textContent = `—— ${gift!.sender}`; } else { from.hidden = true; }
      fin.replaceChildren(document.createTextNode(tr('看专属终章 ')));
      const s = document.createElement('span'); s.textContent = '→'; fin.appendChild(s);
      cust.textContent = tr('为 TA 重新定制这场烟花');
    } else {
      over.textContent = 'EPOCH';
      title.textContent = '2027';
      sub.textContent = '';
      quote.hidden = true; from.hidden = true;
      fin.replaceChildren(document.createTextNode(tr('直达 2027 ')));
      const s = document.createElement('span'); s.textContent = '→'; fin.appendChild(s);
      cust.textContent = tr('给一个人放烟花');
    }
  }

  showEntry(gift: GiftData | null, isGift: boolean) {
    this.renderEntry(gift, isGift);
    this.entry.hidden = false;
    this.entry.classList.remove('leaving');
    // restart entry animations
    const animated = this.entry.querySelectorAll('.entry-overline,.entry-title,.entry-sub,.entry-quote,.entry-cta');
    animated.forEach((el) => {
      const h = el as HTMLElement;
      const prev = h.style.animation;
      h.style.animation = 'none';
      void h.offsetWidth;
      h.style.animation = prev || '';
    });
    this.entryVisible = true;
    this.hud.hidden = true;
    this.freeShown = false;
    this.freeui.hidden = true; this.freeui.classList.remove('visible');
    this.capKey = ''; this.capEl = null; this.captionsEl.replaceChildren();
    this.chargeEl.hidden = true;
    this.yearui.hidden = true; this.yearCard.hidden = true; this.curMonth = -1;
    this.yearHead.hidden = this.yearOutro.hidden = true;
  }

  hideEntryImmediate() {
    this.entryVisible = false;
    this.entry.hidden = true;
    this.entry.classList.remove('leaving');
    this.hud.hidden = false;
  }

  dismissEntry() {
    if (!this.entryVisible) return;
    this.entryVisible = false;
    this.entry.classList.add('leaving');
    window.setTimeout(() => { this.entry.hidden = true; }, 1000);
    this.hud.hidden = false;
  }

  private handleStart(startAt: number) {
    if (!this.entryVisible) return;
    this.dismissEntry();
    this.handlers.onStart(startAt);
  }

  setSound(muted: boolean) {
    this.muted = muted;
    const html = muted ? ICON_OFF : ICON_ON;
    const a = this.root.querySelector('#entry-sound'); const b = this.root.querySelector('#hud-sound');
    if (a) a.innerHTML = html; if (b) b.innerHTML = html;
  }

  // ==================== frame update ====================
  update(d: Director) {
    if (!d.started) return;
    const g = d.globalTime();
    if (Math.abs(g - this.prevUpdateT) > 1.5) {
      this.capKey = ''; this.capEl = null; this.captionsEl.replaceChildren();
      this.curMonth = -1;
    }
    this.playingDirector = d;
    const section = d.phase === 'year' ? 0 : d.freeActive() ? CHAPTERS.length : CHAPTERS.reduce((last, c, i) => g >= c.start ? i : last, 0);
    if (this.chapterIndex !== section) {
      this.chapterIndex = section;
      this.root.querySelector('#chapter-title')!.textContent = edition.chapters[section] ?? tr('自由烟花');
      this.chapters.querySelectorAll('nav button, #play-free').forEach((btn, i) => btn.setAttribute('aria-current', String(i === section)));
    }
    this.hud.classList.toggle('blackout', d.phase === 'main' && d.time >= 15.3 && d.time < 18.95);
    const amplitude = Math.min(1, Math.round(d.voiceLevel * 35) / 8);
    this.hud.style.setProperty('--level', String(amplitude));
    this.prevUpdateT = g;
    const t = d.time;
    this.lastTime = t;
    if (this.hud.hidden) this.hud.hidden = false;
    this.bar.style.width = Math.min(100, (g / TOTAL_DURATION) * 100) + '%';
    for (let i = 0; i < CHAPTERS.length; i++) {
      this.ticks[i]?.classList.toggle('done', g >= CHAPTERS[i].start);
    }
    if (d.phase === 'year') {
      if (this.yearui.hidden) this.yearui.hidden = false;
      this.yearDirector = d;
      this.yearHead.hidden = t >= YEAR_INTRO;
      if (!this.yearHead.hidden) {
        this.yearHead.style.opacity = String(Math.max(0, Math.min(1, (t-.48) / .48, (YEAR_INTRO - t-.3) / .48)));

      }
      this.yearOutro.hidden = t < YEAR_OUTRO_START;
      if (!this.yearOutro.hidden) this.yearOutro.style.opacity = String(Math.min(1, (t - YEAR_OUTRO_START) / .34, (YEAR_DUR - t) / .56));
      this.updateYearCard(t);
      if (this.freeShown) { this.freeShown = false; this.freeui.classList.remove('visible'); this.freeui.hidden = true; }
      this.updateCaption(undefined, t);
      return;
    }
    if (!this.yearui.hidden) {
      this.yearDirector = null;
      this.yearui.hidden = true; this.yearCard.hidden = true;
      this.yearHead.hidden = this.yearOutro.hidden = true;
    }
    // captions (legacy clock)
    const personal = this.entryIsGift && t >= T.finale;
    const c: CaptionCue | undefined = !personal && t < T.free + 0.1 ? CAPTIONS.find((x) => t >= x.start && t < x.end) : undefined;
    this.updateCaption(c, t);
    // free UI
    const showFree = t >= T.free;
    if (showFree !== this.freeShown) {
      this.freeShown = showFree;
      if (showFree) {
        this.freeui.hidden = false;
        requestAnimationFrame(() => { if (this.freeui && !this.freeui.hidden) this.freeui.classList.add('visible'); });
        const hint = this.root.querySelector('#free-hint') as HTMLElement | null;
        if (hint) { hint.style.animation = 'none'; void hint.offsetWidth; hint.style.animation = ''; }
      } else {
        this.freeui.classList.remove('visible');
        window.setTimeout(() => { if (!this.freeShown) this.freeui.hidden = true; }, 700);
      }
    }
  }

  get choosingChapter() { return this.chapters.open; }

  private bindWeekReader() {
    const btn = this.readWeek;
    const hold = (id: number) => {
      if (this.heldPointer !== null || !this.yearDirector || this.yearCard.hidden) return;
      this.heldPointer = id;
      this.yearDirector.pause();
      this.yearCard.classList.add('reading');
      btn.setAttribute('aria-pressed', 'true');
    };
    const release = () => {
      if (this.heldPointer === null) return;
      this.heldPointer = null;
      this.yearCard.classList.remove('reading');
      btn.setAttribute('aria-pressed', 'false');
      // The tab's visibility handler owns suspension while backgrounded.
      if (!document.hidden) this.yearDirector?.resume();
    };
    btn.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || this.heldPointer !== null) return;
      btn.setPointerCapture(e.pointerId);
      hold(e.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      btn.addEventListener(type, (e) => { if (e.pointerId === this.heldPointer) release(); });
    }
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(-1); }
    });
    btn.addEventListener('keyup', (e) => {
      if (this.heldPointer === -1 && (e.key === ' ' || e.key === 'Enter')) release();
    });
    btn.addEventListener('blur', release);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  }

  private updateYearCard(t: number) {
    if (t < YEAR_INTRO || t >= YEAR_OUTRO_START) {
      this.yearCard.hidden = true;
      this.curMonth = -1;
      return;
    }
    this.yearCard.hidden = false;
    const elapsed = t - YEAR_INTRO;
    const idx = Math.min(MONTHS.length - 1, Math.floor(elapsed / MONTH_SPAN));
    if (idx !== this.curMonth) {
      this.curMonth = idx;
      const m = MONTHS[idx];
      const names = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
      this.monthDate.textContent = locale === 'ja' ? (idx+1) + '月' + Number(m.date.slice(3)) + '日' : names[idx] + '  ' + m.date.slice(3);
      this.yearCard.dataset.month = String(idx+1);
      this.root.querySelector('#month-brief')!.textContent = m.brief;
      this.monthNumber.textContent = m.hero;
      this.monthNumber.dataset.width = m.hero.includes(':') ? 'clock' : m.hero.length > 2 ? 'wide' : 'normal';
      this.monthUnit.textContent = m.unit;
      this.monthTitle.textContent = m.title;
      this.monthDetail.textContent = m.detail;
      this.monthExtra.textContent = m.extra;
      this.yearCard.dataset.tint = ['ice','gold','ice','gold','ice','gold','gold','gold','ice','ice','ice','gold'][idx];
      this.yearCard.classList.toggle('long-title', m.title.length >= 14);
    }
    // Animate against the score so a held page, a seek and a film export agree.
    const u = elapsed - idx * MONTH_SPAN;
    // Allow the eye to follow each shell before the small lower third arrives.
    const onset = idx === 4 ? 1.82 : .78;
    const up = Math.max(0, Math.min(1, (u - onset) / .52));
    const out = Math.max(0, Math.min(1, (MONTH_SPAN - .62 - u) / .56));
    const style = this.yearCard.style;
    style.setProperty('--hero-in', String(Math.min(up,out)));
    style.setProperty('--line-in', String(Math.min(Math.max(0,up*1.4-.4),out)));
    style.setProperty('--rise', (this.reduceMotion ? 0 : 7 * (1-up)*(1-up)) + 'px');

  }

  private buildYearList() {
    if (this.yearListBuilt) return;
    this.yearListBuilt = true;
    const wrap = this.root.querySelector('#year-list') as HTMLElement;
    let lastMonth = 0;
    for (const w of YEAR_WEEKS) {
      const story = weeklyCopy(locale, w.week - 1);
      if (w.month !== lastMonth) {
        lastMonth = w.month;
        const h = document.createElement('div'); h.className = 'ymonth';
        h.textContent = String(w.month).padStart(2, '0') + ' · ' + story.month;
        wrap.appendChild(h);
      }
      const row = document.createElement('div');
      row.className = 'yrow' + (w.major ? ' major' : '');
      const a = document.createElement('span'); a.className = 'yw'; a.textContent = 'W' + String(w.week).padStart(2, '0');
      const b = document.createElement('span'); b.className = 'yd'; b.textContent = w.start + '—' + w.end;
      const c = document.createElement('span'); c.className = 'yh'; c.textContent = story.detail;
      const cat = document.createElement('span'); cat.className = 'cat'; cat.textContent = story.category;
      cat.style.color = YEAR_CATS[w.category].colors[0];
      c.appendChild(cat);
      row.append(a, b, c);
      if (story.also) { const d = document.createElement('span'); d.className = 'ya'; d.textContent = story.also; row.appendChild(d); }
      wrap.appendChild(row);
    }
  }
  private openYearSheet() {
    this.buildYearList();
    this.yearSheet.hidden = false;
    const s = this.yearSheet;
    requestAnimationFrame(() => s.classList.add('open'));
  }
  private closeYearSheet() {
    this.yearSheet.classList.remove('open');
    window.setTimeout(() => { this.yearSheet.hidden = true; (document.activeElement as HTMLElement | null)?.blur?.(); }, 380);
  }

  private updateCaption(c: CaptionCue | undefined, t: number) {
    if (!c) {
      if (this.capEl) { this.capEl.classList.remove('visible'); this.capEl.style.opacity = '0'; }
      this.capKey = '';
      return;
    }
    const key = c.start + '|' + c.tag;
    if (key !== this.capKey) {
      this.capKey = key;
      const el = document.createElement('div');
      const closing = c.start >= T.finale;
      el.className = 'cap center' + (c.future ? ' future' : '') + (closing ? ' closing' : '');
      if (!closing) {
        const tag = document.createElement('div'); tag.className = 'cap-tag';
        tag.textContent = (c.forecast ? edition.forecastLabel : c.future ? edition.predictionLabel : edition.yearLabel) + '  /  ' + c.tag;
        el.appendChild(tag);
      }
      if (c.figure) {
        const figure = document.createElement('div'); figure.className = 'cap-figure';
        figure.textContent = c.figure; el.appendChild(figure);
      }
      if (c.title.length > 12) el.classList.add('long');
      const title = document.createElement('div'); title.className = 'cap-title'; title.textContent = c.title; el.appendChild(title);
      if (c.sub) { const sub = document.createElement('div'); sub.className = 'cap-sub'; sub.textContent = c.sub; el.appendChild(sub); }
      this.captionsEl.replaceChildren(el);
      this.capEl = el; this.capStart = c.start; this.capEnd = c.end;
    }
    if (this.capEl) {
      const dwell = c.sub ? 5.15 : 3.95;
      const cut = Math.min(this.capEnd-.18, this.capStart+dwell);
      const fade = Math.max(0, Math.min(1, (t - this.capStart-.08) / .35, (cut - t) / .42));
      this.capEl.classList.toggle('visible', fade > .02);
      this.capEl.style.opacity = String(fade);
      this.capEl.style.transform = this.reduceMotion ? 'none' : 'translateY(' + (8 * (1 - fade)) + 'px)';
    }
  }

  // ==================== free mode / AI / duo ====================
  private async submitPrompt(prompt: string) {
    const form = this.root.querySelector('#ai-form') as HTMLElement | null;
    const input = this.root.querySelector('#ai-input') as HTMLInputElement | null;
    const sug = this.root.querySelector('#ai-suggest') as HTMLElement | null;
    form?.classList.add('loading');
    sug?.classList.add('hidden');
    try {
      await this.handlers.onAIFire(prompt);
      if (input) { input.value = ''; input.blur(); }
    } finally {
      form?.classList.remove('loading');
    }
  }

  showAICard(res: AIResult) {
    const card = this.root.querySelector('#ai-card') as HTMLElement | null;
    if (!card) return;
    const tag = this.root.querySelector('#ai-card-tag') as HTMLElement;
    const title = this.root.querySelector('#ai-card-title') as HTMLElement;
    const note = this.root.querySelector('#ai-card-note') as HTMLElement;
    const chips = this.root.querySelector('#ai-card-chips') as HTMLElement;
    tag.textContent = res.source === 'llm' ? tr('AI 烟花导演 · 大模型即兴编排') : tr('AI 烟花导演 · 离线创作');
    title.textContent = res.title;
    note.textContent = res.note;
    chips.replaceChildren();
    for (const tg of res.tags) { const s = document.createElement('span'); s.textContent = tg; chips.appendChild(s); }
    card.hidden = false;
    const sug = this.root.querySelector('#ai-suggest') as HTMLElement | null;
    sug?.classList.add('hidden');
    requestAnimationFrame(() => card.classList.add('visible'));
    window.clearTimeout(this.aiCardTimer);
    this.aiCardTimer = window.setTimeout(() => {
      card.classList.remove('visible');
      window.setTimeout(() => { card.hidden = true; }, 600);
      sug?.classList.remove('hidden');
    }, 7200);
  }

  setDuo(online: boolean, peerName: string, bothFull = false) {
    for (const chip of this.duoChips) {
      chip.hidden = !online;
      const span = chip.querySelector('span');
      if (span) span.textContent = bothFull ? tr('双人共振蓄力中…') : (peerName ? `${peerName} · ${tr('同屏在线')}` : tr('TA · 同屏在线'));
      chip.classList.toggle('resonating', online && bothFull);
    }
  }
  showDuoNotice(text: string) { this.toast(text, true); }

  setCharge(x: number, y: number, charge: number, holding: boolean, bothFull: boolean) {
    if (!holding) { if (!this.chargeEl.hidden) this.chargeEl.hidden = true; return; }
    this.chargeEl.hidden = false;
    this.chargeEl.style.left = Math.round(x) + 'px';
    this.chargeEl.style.top = Math.round(y) + 'px';
    this.chargeArc.style.strokeDashoffset = String(263.9 * (1 - Math.max(0, Math.min(1, charge))));
    this.chargeEl.classList.toggle('full', bothFull || charge >= 0.985);
    this.chargeLabel.textContent = bothFull ? tr('双人共振 · 松开') : charge >= 0.985 ? tr('蓄满 · 松开绽放') : tr('按住蓄力 · 松开绽放');
  }

  // ==================== gift sheet ====================
  get sharing() { return !this.sheet.hidden; }

  private presentGiftSheet() {
    window.clearTimeout(this.sheetCloseTimer);
    if (this.sheet.hidden) {
      this.returnFocus = document.activeElement as HTMLElement | null;
      for (const sibling of Array.from(this.root.children) as HTMLElement[]) {
        if (sibling !== this.sheet && sibling !== this.toastEl) sibling.inert = true;
      }
    }
    this.sheet.hidden = false;
    requestAnimationFrame(() => {
      this.sheet.classList.add('open');
      this.sheet.querySelector<HTMLButtonElement>('button[data-close]')?.focus({ preventScroll: true });
    });
  }

  shareCurrent() {
    const gift = this.handlers.getCurrentGift();
    if (!gift.name && !gift.blessing && !gift.photos?.length) return;
    this.presentGiftSheet();
    this.showGift(gift);
  }

  openGiftSheet(g: GiftData = this.handlers.getCurrentGift()) {
    this.video.clear();
    this.root.querySelector('#gift-title')!.textContent = tr('把烟花送给你喜欢的人');
    (this.root.querySelector('#g-name') as HTMLInputElement).value = g.name || '';
    (this.root.querySelector('#g-blessing') as HTMLTextAreaElement).value = g.blessing || '';
    (this.root.querySelector('#g-sender') as HTMLInputElement).value = g.sender || '';
    ++this.photoSession;
    window.clearTimeout(this.sheetCloseTimer);
    this.root.querySelector<HTMLInputElement>('#g-photo-input')!.disabled = false;
    this.root.querySelector<HTMLButtonElement>('#btn-generate')!.disabled = false;
    this.root.querySelector<HTMLInputElement>('#g-duo')!.checked = false;
    this.formPhotos = [...(g.photos || [])];
    this.renderPhotoSlots();
    (this.root.querySelector('#gift-form') as HTMLElement).hidden = false;
    (this.root.querySelector('#gift-result') as HTMLElement).hidden = true;
    this.root.querySelector('#gift-form .sheet-body')!.scrollTop = 0;
    this.presentGiftSheet();
  }

  closeSheet() {
    this.sheet.classList.remove('open');
    window.clearTimeout(this.sheetCloseTimer);
    ++this.photoSession;
    this.video.clear();
    this.sheetCloseTimer = window.setTimeout(() => {
      this.sheet.hidden = true;
      for (const sibling of Array.from(this.root.children) as HTMLElement[]) sibling.inert = false;
      this.returnFocus?.focus({ preventScroll: true });
    }, 380);
  }

  private renderPhotoSlots() {
    const wrap = this.root.querySelector('#photo-slots') as HTMLElement;
    wrap.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const slot = document.createElement('div');
      slot.className = 'photo-slot' + (this.formPhotos[i] ? ' filled' : '');
      if (this.formPhotos[i]) {
        const img = document.createElement('img');
        img.src = this.formPhotos[i]; img.alt = tr('合照');
        slot.appendChild(img);
        const rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'rm'; rm.textContent = '✕'; rm.setAttribute('aria-label', tr('移除照片'));
        rm.addEventListener('click', () => { this.formPhotos.splice(i, 1); this.renderPhotoSlots(); });
        slot.appendChild(rm);
      } else {
        const plus = document.createElement('span'); plus.className = 'plus'; plus.textContent = '+';
        slot.appendChild(plus);
        slot.addEventListener('click', () => {
          if (this.formPhotos.length >= 3) { this.toast(tr('最多 3 张合照')); return; }
          (this.root.querySelector('#g-photo-input') as HTMLInputElement).click();
        });
      }
      wrap.appendChild(slot);
    }
  }

  private async generateLink() {
    const name = (this.root.querySelector('#g-name') as HTMLInputElement).value.trim().slice(0, 12);
    const blessing = (this.root.querySelector('#g-blessing') as HTMLTextAreaElement).value.trim().slice(0, 40);
    const sender = (this.root.querySelector('#g-sender') as HTMLInputElement).value.trim().slice(0, 12);
    if (!name && !blessing && !this.formPhotos.length) { this.toast(tr('至少写下 TA 的名字，或一句祝福')); return; }
    const btn = this.root.querySelector('#btn-generate') as HTMLButtonElement;
    btn.disabled = true;
    try {
      const room = this.root.querySelector<HTMLInputElement>('#g-duo')!.checked ? genRoomId(16) : undefined;
      const gift = sanitizeGift({ name, blessing, sender, photos: [...this.formPhotos], room });
      if (!gift || !(gift.name || gift.blessing || gift.photos?.length)) {
        this.toast(tr('至少写下 TA 的名字，或一句祝福'));
        return;
      }
      this.showGift(gift);
      await this.handlers.onGiftSave(gift);
    } catch (e) {
      console.error(e);
      this.toast(tr('生成失败，请再试一次'));
    } finally {
      btn.disabled = false;
    }
  }

  private showGift(gift: GiftData) {
    const $ = (id: string) => document.getElementById(id)!;
    this.video.clear();
    this.generatedGift = gift;
    const link = buildGiftLink(gift, giftBase());
    const long = link.length > 36000;
    this.generatedLink = long ? '' : link;
    $('gift-title').textContent = tr('分享这场烟花');
    $('gift-form').hidden = true;
    $('gift-result').hidden = false;
    $('gift-result').scrollTop = 0;
    $('btn-preview').querySelector('.result-title')!.textContent = gift.name || tr('这场烟花，送给你');
    $('result-wish').textContent = [gift.blessing, gift.sender && '— ' + gift.sender].filter(Boolean).join('  ');
    $('result-note').textContent = long ? tr('带照片的链接太长了。请直接做成视频，或减少照片。')
      : link.length > 1900 ? tr('照片会让链接变长，聊天软件可能会截断。也可以直接发视频。')
      : this.entryVisible ? tr('对方打开链接，就能看到这场烟花。') : tr('文字或照片会出现在链接和视频中，请只分享给信任的人。');
    $('link-actions').hidden = $('link-details').hidden = long;
    $('link-details').removeAttribute('open');
    $('link-box').textContent = this.generatedLink;
    $('link-meta').textContent = `${link.length.toLocaleString(locale)} ${tr('字符')} · ${gift.room ? tr('可同屏放烟花') : tr('单人观看')}${gift.photos?.length ? tr(' · 合照已编码') : ''}`;
    $('btn-share').hidden = !canNativeShare();
    $('btn-copy').className = canNativeShare() ? 'btn-ghost' : 'btn-primary';
    $('btn-copy').querySelector('span')!.textContent = tr('复制链接');
    this.renderQR(link);
    $('link-details').querySelector('summary')!.textContent =
      $('qr-wrap').hidden ? tr('查看链接') : tr('查看链接和二维码');
    const languagesNav = $('gift-languages');
    languagesNav.replaceChildren();
    if (!long) for (const id of Object.keys(languages) as Locale[]) {
      const a = document.createElement('a');
      a.href = editionUrl(id, link);
      a.lang = id; a.textContent = languages[id];
      if (id === locale) a.setAttribute('aria-current', 'page');
      languagesNav.append(a);
    }
  }

  private renderQR(url: string) {
    const wrap = this.root.querySelector('#qr-wrap') as HTMLElement;
    wrap.replaceChildren();
    if (url.length > 1150) { wrap.hidden = true; return; }
    try {
      let qr: ReturnType<typeof qrcode> | null = null;
      for (let type = 4; type <= 40; type++) {
        try {
          const q = (qrcode as unknown as (t: number, e: 'L') => ReturnType<typeof qrcode>)(type, 'L');
          q.addData(url, 'Byte');
          q.make();
          if (q.getModuleCount() <= 177) { qr = q; break; }
        } catch { /* try larger */ }
      }
      if (!qr) { wrap.hidden = true; return; }
      const n = qr.getModuleCount();
      const quiet = 4;
      const cell = Math.max(2, Math.floor(360 / (n + quiet * 2)));
      const size = cell * (n + quiet * 2);
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      canvas.style.width = Math.min(220, size) + 'px';
      canvas.style.height = Math.min(220, size) + 'px';
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#1a130b';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
      }
      wrap.appendChild(canvas);
      wrap.hidden = false;
    } catch { wrap.hidden = true; }
  }

  private async copyLink() {
    if (!this.generatedLink) return;
    const ok = await copyText(this.generatedLink);
    if (!ok) this.root.querySelector('#link-details')!.setAttribute('open', '');
    this.toast(ok ? tr('链接已复制，去发给 TA 吧') : tr('复制失败，请长按链接手动复制'));
    if (ok) {
      const span = this.root.querySelector('#btn-copy span') as HTMLElement | null;
      if (span) { span.textContent = tr('已复制 ✓'); window.setTimeout(() => { if (span) span.textContent = tr('复制链接'); }, 2400); }
    }
  }

  private async shareLink() {
    if (!this.generatedLink) return;
    const g = this.generatedGift;
    const text = (g?.name ? g.name + (locale === 'en' ? ', ' : locale === 'ja' ? '、' : '，') : '') +
      tr('零点，一起看烟花吗？');
    if (canNativeShare()) {
      const r = await nativeShare({ title: tr('EPOCH 2027 · 专属跨年烟花'), text, url: this.generatedLink });
      if (r === 'shared') return;
      if (r === 'cancelled') return;
    }
    const ok = await copyText(this.generatedLink);
    this.toast(ok ? tr('当前浏览器不支持系统分享，链接已复制') : tr('复制失败，请长按链接手动复制'));
  }

  private async previewGift() {
    if (!this.generatedGift) return;
    const g = this.generatedGift;
    this.closeSheet();
    await this.handlers.onGiftPreview(g);
  }

  // ==================== AI settings sheet ====================
  private openAISettings() {
    const cfg = loadLLMConfig();
    (this.root.querySelector('#llm-url') as HTMLInputElement).value = cfg?.baseUrl || '';
    (this.root.querySelector('#llm-model') as HTMLInputElement).value = cfg?.model || '';
    (this.root.querySelector('#llm-key') as HTMLInputElement).value = cfg?.apiKey || '';
    this.aiSheet.hidden = false;
    const s = this.aiSheet;
    requestAnimationFrame(() => s.classList.add('open'));
  }
  private closeAISheet() {
    this.aiSheet.classList.remove('open');
    window.setTimeout(() => { this.aiSheet.hidden = true; (document.activeElement as HTMLElement | null)?.blur?.(); }, 380);
  }

  // ==================== toast ====================
  toast(msg: string, top = false) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.toggle('top', top);
    this.toastEl.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('visible'), 2800);
  }
}
