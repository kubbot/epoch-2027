import { T } from '../show/timeline';
import { YEAR_DUR, YEAR_INTRO, WEEK_DUR, YEAR_OUTRO_START, YEAR_WEEKS, YEAR_WEEKS_COUNT } from '../show/year2026';

export interface SfxOpts { size?: number; pan?: number; pitch?: number; }

const M = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  ctx: AudioContext | null = null;
  muted = false;
  private master!: GainNode;
  private comp!: DynamicsCompressorNode;
  private convolver!: ConvolverNode;
  private wet!: GainNode;
  private music!: GainNode;
  private musicSend!: GainNode;
  private sfxBus!: GainNode;
  private sfxSend!: GainNode;
  private noise!: AudioBuffer;
  private voices: AudioScheduledSourceNode[] = [];
  private freeTimer: number | null = null;
  private freeNextTime = 0;
  private showBase = 0;
  private yearBase = 0;
  private yearEndCtx = 0;
  private duckLevel = 1;

  get ready() { return !!this.ctx; }

  init() {
    if (this.ctx) return;
    const AC: typeof AudioContext = (window as unknown as { AudioContext: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.82;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -15;
    this.comp.knee.value = 22;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.006;
    this.comp.release.value = 0.22;
    this.master.connect(this.comp);
    this.comp.connect(ctx.destination);

    // reverb impulse (warm, 2.8s)
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * 2.8);
    const ir = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        const n = Math.random() * 2 - 1;
        lp = lp * 0.62 + n * 0.38;
        d[i] = lp * Math.pow(1 - k, 2.6) * (k < 0.012 ? k / 0.012 : 1);
      }
    }
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = ir;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.52;
    this.convolver.connect(this.wet);
    this.wet.connect(this.master);

    // SFX noise buffer
    const nlen = Math.floor(rate * 2.0);
    this.noise = ctx.createBuffer(1, nlen, rate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;

    this.replaceBuses();
  }

  private replaceBuses() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const old = [this.music, this.musicSend, this.sfxBus, this.sfxSend].filter(Boolean) as GainNode[];
    for (const g of old) {
      try {
        g.gain.cancelScheduledValues(ctx.currentTime);
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        window.setTimeout(() => { try { g.disconnect(); } catch { /* ignore */ } }, 400);
      } catch { /* ignore */ }
    }
    const mk = (): [GainNode, GainNode] => {
      const bus = ctx.createGain();
      bus.gain.value = 1;
      bus.connect(this.master);
      const send = ctx.createGain();
      send.gain.value = 0.85;
      bus.connect(send);
      send.connect(this.convolver);
      return [bus, send];
    };
    [this.music, this.musicSend] = mk();
    [this.sfxBus, this.sfxSend] = mk();
    this.duckLevel = 1;
    this.music.gain.value = 1;
  }

  async unlock() {
    this.init();
    if (this.ctx && this.ctx.state !== 'running') {
      try { await this.ctx.resume(); } catch { /* ignore */ }
    }
  }
  setMuted(m: boolean) {
    this.muted = m;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0 : 0.82, this.ctx.currentTime, 0.04);
  }
  async pause() { if (this.ctx && this.ctx.state === 'running') { try { await this.ctx.suspend(); } catch { /* ignore */ } } }
  async resume() { if (this.ctx && this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch { /* ignore */ } } }

  stopAll() {
    if (this.freeTimer) { clearInterval(this.freeTimer); this.freeTimer = null; }
    for (const v of this.voices) { try { v.stop(); } catch { /* ignore */ } }
    this.voices = [];
    if (!this.ctx) return;
    this.replaceBuses();
  }

  duck(amount: number, seconds = 0.6) {
    if (!this.ctx) return;
    this.duckLevel = amount;
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setTargetAtTime(amount, this.ctx.currentTime, Math.max(0.03, seconds / 3));
  }

  // ================= instruments =================
  private pan(pan: number, dest: AudioNode): AudioNode {
    const ctx = this.ctx!;
    if (Math.abs(pan) < 0.02 || typeof ctx.createStereoPanner !== 'function') return dest;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(dest);
    return p;
  }
  private mkSub(t: number, dur: number, freq: number, gain: number, attack = 0.4, release = 1.2, dest?: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack, dur) + release);
    o.connect(g); g.connect(dest ?? this.music);
    o.start(t); o.stop(t + Math.max(attack, dur) + release + 0.05);
    this.voices.push(o);
  }
  private mkPad(t: number, dur: number, freqs: number[], gain: number, o: { cutoff?: number; attack?: number; release?: number; detune?: number; wave?: OscillatorType; dest?: AudioNode } = {}) {
    const ctx = this.ctx!;
    const cutoff = o.cutoff ?? 1050, attack = o.attack ?? 1.4, release = o.release ?? 2.0, detune = o.detune ?? 7, wave = o.wave ?? 'sawtooth';
    const per = gain / Math.max(1, freqs.length);
    for (const f of freqs) {
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(cutoff * 0.62, t);
      filt.frequency.linearRampToValueAtTime(cutoff, t + Math.min(dur * 0.6, 3.0));
      filt.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(per, t + attack);
      g.gain.setValueAtTime(per, t + dur);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
      filt.connect(g); g.connect(o.dest ?? this.music);
      for (const d of [-detune, detune]) {
        const osc = ctx.createOscillator(); osc.type = wave; osc.frequency.value = f; osc.detune.value = d;
        osc.connect(filt); osc.start(t); osc.stop(t + dur + release + 0.1); this.voices.push(osc);
      }
    }
  }
  private mkSinePad(t: number, dur: number, freqs: number[], gain: number, attack = 2.0, release = 3.0) {
    const ctx = this.ctx!;
    const per = gain / Math.max(1, freqs.length);
    for (const f of freqs) {
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(per, t + attack); g.gain.setValueAtTime(per, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
      osc.connect(g); g.connect(this.music); osc.start(t); osc.stop(t + dur + release + 0.1); this.voices.push(osc);
    }
  }
  private mkBell(t: number, freq: number, gain: number, decay = 2.2, pan = 0, dest?: AudioNode) {
    const ctx = this.ctx!;
    const bus = dest ?? this.music;
    const out = this.pan(pan, bus);
    const partials = [1, 2.0, 2.76, 4.07, 5.43];
    const weights = [1, 0.36, 0.2, 0.11, 0.06];
    for (let k = 0; k < partials.length; k++) {
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq * partials[k];
      const g = ctx.createGain();
      const d = decay / (1 + k * 0.55);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain * weights[k], t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + d + 0.05); this.voices.push(osc);
    }
  }
  private mkPluck(t: number, freq: number, gain: number, decay = 0.28, pan = 0, bright = 1) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = freq;
    const osc2 = ctx.createOscillator(); osc2.type = 'sine'; osc2.frequency.value = freq * 2.005;
    const g2 = ctx.createGain(); g2.gain.value = 0.22 * bright;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass';
    filt.frequency.setValueAtTime(3800 * bright, t); filt.frequency.exponentialRampToValueAtTime(850, t + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(filt); osc2.connect(g2); g2.connect(filt); filt.connect(g); g.connect(out);
    osc.start(t); osc2.start(t); osc.stop(t + decay + 0.05); osc2.stop(t + decay + 0.05);
    this.voices.push(osc, osc2);
  }
  private mkFm(t: number, freq: number, gain: number, decay = 0.26, pan = 0, bright = 2.2) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = freq;
    const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = freq * 2.0;
    const modG = ctx.createGain();
    modG.gain.setValueAtTime(freq * bright, t);
    modG.gain.exponentialRampToValueAtTime(freq * 0.12, t + decay);
    mod.connect(modG); modG.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    car.connect(g); g.connect(out);
    car.start(t); mod.start(t); car.stop(t + decay + 0.05); mod.stop(t + decay + 0.05);
    this.voices.push(car, mod);
  }
  private mkLead(t: number, freq: number, dur: number, gain: number, pan = 0) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2.0;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const g = ctx.createGain();
    const a = 0.06, r = 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.setTargetAtTime(gain * 0.72, t + a, 0.25);
    g.gain.setValueAtTime(gain * 0.72, t + Math.max(a, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a, dur) + r);
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
    o1.start(t); o2.start(t); o1.stop(t + Math.max(a, dur) + r + 0.05); o2.stop(t + Math.max(a, dur) + r + 0.05);
    this.voices.push(o1, o2);
  }
  private mkBass(t: number, freq: number, dur: number, gain: number, cutoff = 320) {
    const ctx = this.ctx!;
    const saw = ctx.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = freq;
    const sine = ctx.createOscillator(); sine.type = 'sine'; sine.frequency.value = freq;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff * 1.8, t); filt.frequency.exponentialRampToValueAtTime(cutoff * 0.7, t + dur * 0.8); filt.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.setValueAtTime(gain, t + Math.max(0.02, dur * 0.75)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    const sg = ctx.createGain(); sg.gain.value = 0.65;
    saw.connect(filt); sine.connect(sg); sg.connect(filt); filt.connect(g); g.connect(this.music);
    saw.start(t); sine.start(t); saw.stop(t + dur + 0.12); sine.stop(t + dur + 0.12);
    this.voices.push(saw, sine);
  }
  private mkKick(t: number, gain: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const out = dest ?? this.music;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(138, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3); this.voices.push(o);
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(gain * 0.22, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.04); this.voices.push(n);
  }
  private mkTaiko(t: number, gain: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(104, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.32);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.65); this.voices.push(o);
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(gain * 0.55, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    n.connect(lp); lp.connect(ng); ng.connect(this.music); n.start(t); n.stop(t + 0.32); this.voices.push(n);
  }
  private mkHat(t: number, gain: number, open = false, pan = 0) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.playbackRate.value = 1.3;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7600;
    const g = ctx.createGain(); const d = open ? 0.18 : 0.035;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.connect(hp); hp.connect(g); g.connect(out); n.start(t, Math.random() * 1.2); n.stop(t + d + 0.02); this.voices.push(n);
  }
  private mkClap(t: number, gain: number, pan = 0) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.013;
      const n = ctx.createBufferSource(); n.buffer = this.noise;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain * (i === 2 ? 1 : 0.55), tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + (i === 2 ? 0.14 : 0.03));
      n.connect(bp); bp.connect(g); g.connect(out); n.start(tt, Math.random()); n.stop(tt + 0.16); this.voices.push(n);
    }
  }
  private mkSweep(t: number, dur: number, gain: number, f0: number, f1: number, q = 1.1, dest?: AudioNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t); filt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
    src.connect(filt); filt.connect(g); g.connect(dest ?? this.music);
    src.start(t); src.stop(t + dur + 0.35); this.voices.push(src);
  }
  private mkWind(t: number, dur: number, gain: number, freq = 420) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = freq; lp.Q.value = 0.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.35); g.gain.linearRampToValueAtTime(gain * 0.7, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.0);
    src.connect(lp); lp.connect(g); g.connect(this.music); src.start(t); src.stop(t + dur + 1.1); this.voices.push(src);
  }
  private mkHeartbeat(t: number, gain: number) {
    const ctx = this.ctx!;
    for (let i = 0; i < 2; i++) {
      const tt = t + i * 0.27;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(64, tt); o.frequency.exponentialRampToValueAtTime(40, tt + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(gain * (i === 0 ? 1 : 0.72), tt + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.3);
      o.connect(g); g.connect(this.music); o.start(tt); o.stop(tt + 0.34); this.voices.push(o);
    }
  }
  private mkBlip(t: number, gain: number, pan = 0) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    [1320, 1760].forEach((f, i) => {
      const tt = t + i * 0.09;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(gain, tt + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.1);
      o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.12); this.voices.push(o);
    });
  }

  // ================= SFX =================
  sfx(name: string, opts: SfxOpts = {}) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    const bus = this.sfxBus;
    const size = Math.max(0.15, opts.size ?? 1);
    const pan = opts.pan ?? 0;
    const out = this.pan(pan, bus);
    const mkNoise = (dur: number, type: BiquadFilterType, freq: number, gain: number, q = 0.8, attack = 0.005, fEnd?: number) => {
      const n = ctx.createBufferSource(); n.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (fEnd) f.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random() * 1.2); n.stop(t + dur + 0.05);
    };
    const thump = (f0: number, f1: number, dur: number, gain: number) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.75);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    };
    switch (name) {
      case 'boom': {
        const s = Math.min(2.6, size);
        thump(150, 38, 0.48 + 0.12 * s, 0.42 * s);
        mkNoise(0.5 + 0.2 * s, 'lowpass', 520 + 900 * Math.min(1, s), 0.42 * s, 0.7, 0.004, 240);
        if (s > 0.9) mkNoise(0.9, 'highpass', 3600, 0.05 * s, 0.6, 0.05);
        break;
      }
      case 'bigboom': {
        const s = Math.min(3, size);
        thump(140, 32, 0.95, 0.6 * s);
        thump(70, 28, 1.5, 0.32 * s);
        mkNoise(1.1 + 0.3 * s, 'lowpass', 1300, 0.5 * s, 0.7, 0.004, 220);
        mkNoise(1.6, 'highpass', 3200, 0.07 * s, 0.5, 0.08);
        break;
      }
      case 'pop': {
        const p = opts.pitch ?? 1;
        thump(420 * p, 120 * p, 0.09, 0.1 * size);
        mkNoise(0.05, 'highpass', 2600, 0.07 * size, 0.6);
        break;
      }
      case 'crackle': {
        for (let i = 0; i < 12; i++) {
          const tt = t + Math.random() * 0.8;
          const n = ctx.createBufferSource(); n.buffer = this.noise;
          const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3000 + Math.random() * 2400; hp.Q.value = 0.7;
          const g = ctx.createGain(); const d = 0.025 + Math.random() * 0.05;
          g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime((0.05 + Math.random() * 0.07) * size, tt + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, tt + d);
          n.connect(hp); hp.connect(g); g.connect(out); n.start(tt, Math.random()); n.stop(tt + d + 0.02);
        }
        break;
      }
      case 'shimmer': {
        for (let i = 0; i < 8; i++) {
          const tt = t + i * 0.07 + Math.random() * 0.06;
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2200 + Math.random() * 3200;
          const g = ctx.createGain(); const d = 0.5 + Math.random() * 0.7;
          g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(0.03 * size, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + d);
          o.connect(g); g.connect(out); o.start(tt); o.stop(tt + d + 0.05);
        }
        break;
      }
      case 'fizz': {
        mkNoise(0.8, 'highpass', 4200, 0.09 * size, 0.6, 0.06);
        break;
      }
      case 'whoosh': {
        mkNoise(0.75, 'bandpass', 320, 0.055 * size, 1.4, 0.2, 1500);
        break;
      }
      case 'distant': {
        thump(96, 40, 0.6, 0.24 * size);
        mkNoise(0.9, 'lowpass', 520, 0.3 * size, 0.7, 0.02, 160);
        break;
      }
    }
  }

  // ================= score =================
  /** Start the 2026 week-by-week chapter and queue the main show (from Act 1) to begin seamlessly when it ends. */
  startYearScore(offset = 0) {
    if (!this.ctx) return;
    if (this.freeTimer) { clearInterval(this.freeTimer); this.freeTimer = null; }
    for (const v of this.voices) { try { v.stop(); } catch { /* ignore */ } }
    this.voices = [];
    this.replaceBuses();
    this.yearBase = this.ctx.currentTime + 0.16 - offset;
    this.yearEndCtx = this.yearBase + YEAR_DUR;
    this.scheduleYearScore(this.yearBase, offset);
    // legacy Act 1 starts at t=10 exactly at yearEndCtx
    this.scheduleScore(this.yearEndCtx - 10, 10);
  }

  private scheduleYearScore(base: number, off: number) {
    const at = (t: number) => base + t;
    const on = (t: number) => t >= off - 0.06;
    const beat = WEEK_DUR / 2; // 0.64s -> one week = 2 beats
    const chords: number[][] = [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]];
    const roots = [38, 35, 43, 33];
    const scale = [74, 76, 78, 81, 83, 86, 88, 83, 81, 86, 90];
    const outroT = YEAR_OUTRO_START;

    // intro swell
    if (on(0.1)) {
      this.mkSub(at(0.1), YEAR_INTRO + 0.4, M(38), 0.17, 1.4, 1.2);
      this.mkPad(at(0.25), YEAR_INTRO - 0.5, [50, 57, 62, 66, 69].map(M), 0.13, { cutoff: 900, attack: 1.6, release: 1.6 });
      this.mkBell(at(0.9), M(86), 0.07, 2.4, -0.3);
      this.mkBell(at(2.0), M(81), 0.055, 2.2, 0.3);
    }
    if (on(0.3)) this.mkSweep(at(0.3), YEAR_INTRO - 0.5, 0.06, 220, 1600, 1.0);

    // month chords + sub
    for (let m = 0; m < 12; m++) {
      const first = YEAR_WEEKS.findIndex((w) => w.month === m + 1);
      const count = YEAR_WEEKS.filter((w) => w.month === m + 1).length;
      if (first < 0) continue;
      const tM = YEAR_INTRO + first * WEEK_DUR;
      const dur = count * WEEK_DUR;
      const ch = chords[m % 4];
      if (on(tM)) {
        this.mkPad(at(tM), dur - 0.1, ch.map(M), 0.1 + m * 0.004, { cutoff: 950 + m * 70, attack: 0.5, release: 1.4, detune: 7 });
        this.mkSub(at(tM), dur - 0.3, M(roots[m % 4]), 0.15, 0.2, 0.7);
        this.mkBell(at(tM), M(ch[ch.length - 1] + 12), 0.065, 2.0, (m % 2 ? 0.4 : -0.4));
        this.mkTaiko(at(tM), 0.26);
      }
    }

    // weekly pulse: bell + soft kick + plucks; energy rises in thirds
    for (let i = 0; i < YEAR_WEEKS_COUNT; i++) {
      const w = YEAR_WEEKS[i];
      const tW = Math.max(0, YEAR_INTRO + i * WEEK_DUR);
      if (!on(tW)) continue;
      const n = scale[(i * 2) % scale.length] + (i >= 36 ? 12 : 0);
      const pan = (i % 2 ? 0.32 : -0.32);
      this.mkBell(at(tW), M(n + 12), w.major ? 0.06 : 0.036, 1.3, pan);
      this.mkPluck(at(tW), M(n - 12), 0.05 + (i > 34 ? 0.015 : 0), 0.34, -pan, 1.15);
      if (i >= 3) this.mkKick(at(tW), 0.14 + Math.min(0.12, i * 0.0022));
      if (i >= 18) {
        // 8th-note arpeggio for half a week until the next week
        const tones = chords[w.month % 4 === 0 ? 3 : (w.month - 1) % 4].map((x) => x + 12);
        for (let k = 0; k < 4; k++) {
          const tt = tW + k * (WEEK_DUR / 4);
          if (tt >= outroT - 0.1) break;
          this.mkPluck(at(tt), M(tones[(k + i) % tones.length]), 0.038 + (i > 34 ? 0.012 : 0), 0.26, k % 2 ? 0.3 : -0.3, 1.2);
        }
      }
      if (i >= 24) {
        for (let k = 0; k < 8; k++) {
          const tt = tW + k * (WEEK_DUR / 8);
          if (tt >= outroT - 0.1) break;
          this.mkHat(at(tt), k % 2 === 0 ? 0.022 : 0.036, k === 7, k % 2 ? 0.22 : -0.22);
        }
      }
      if (i >= 36) {
        if (w.monthStart || i % 3 === 0) this.mkClap(at(tW + beat), 0.11, 0.2);
        this.mkBass(at(tW + 0.02), M(roots[(w.month - 1) % 4]), 0.34, 0.15 + Math.min(0.08, (i - 36) * 0.004), 300);
      }
    }

    // outro: full D major lift into Act 1
    if (on(outroT - 2.8)) this.mkSweep(at(outroT - 2.8), 2.8, 0.1, 260, 3200, 1.0);
    if (on(outroT)) {
      this.mkTaiko(at(outroT), 0.5);
      this.mkSub(at(outroT), 2.2, M(38), 0.24, 0.05, 1.8);
      this.mkPad(at(outroT), YEAR_DUR - outroT - 1.0, [50, 57, 62, 66, 69, 74].map(M), 0.15, { cutoff: 1900, attack: 0.35, release: 1.3, detune: 8 });
      [86, 90, 93, 98, 93, 90].forEach((n, k) => this.mkBell(at(outroT + 0.25 + k * 0.42), M(n), 0.065, 1.6, k % 2 ? 0.4 : -0.4));
    }
    // gentle handoff: fade generated year voices are left to ring; main pad begins at yearEndCtx
  }

  startScore(offset = 0) {
    if (!this.ctx) return;
    if (this.freeTimer) { clearInterval(this.freeTimer); this.freeTimer = null; }
    for (const v of this.voices) { try { v.stop(); } catch { /* ignore */ } }
    this.voices = [];
    this.replaceBuses();
    this.showBase = this.ctx.currentTime + 0.14 - offset;
    this.scheduleScore(this.showBase, offset);
  }

  private scheduleScore(base: number, off: number) {
    const at = (t: number) => base + t;
    const on = (t: number) => t >= off - 0.06;
    const pad = (t: number, dur: number, notes: number[], gain: number, o?: Parameters<AudioEngine['mkPad']>[4]) => { if (on(t)) this.mkPad(at(t), dur, notes.map(M), gain, o); };
    const sub = (t: number, dur: number, note: number, gain: number, a = 0.4, r = 1.2) => { if (on(t)) this.mkSub(at(t), dur, M(note), gain, a, r); };
    const bell = (t: number, note: number, gain: number, decay = 2.4, pan = 0) => { if (on(t)) this.mkBell(at(t), M(note), gain, decay, pan); };
    const pluck = (t: number, note: number, gain: number, decay = 0.3, pan = 0, bright = 1) => { if (on(t)) this.mkPluck(at(t), M(note), gain, decay, pan, bright); };
    const lead = (t: number, note: number, dur: number, gain: number, pan = 0) => { if (on(t)) this.mkLead(at(t), M(note), dur, gain, pan); };
    const sweep = (t: number, dur: number, gain: number, f0: number, f1: number, q = 1.1) => { if (on(t)) this.mkSweep(at(t), dur, gain, f0, f1, q); };

    // ---------- PROLOGUE 0–10 ----------
    if (off < 10.2) {
      sub(0.15, 8.8, 38, 0.2, 1.8, 2.2);
      pad(0.4, 8.2, [50, 57, 64, 65], 0.17, { cutoff: 760, attack: 2.4, release: 2.4 });
      sweep(6.4, 3.4, 0.07, 240, 1500);
      [74, 69, 77, 72, 81, 76].forEach((n, i) => bell(2.1 + i * 1.05 + (i > 2 ? 0.2 : 0), n, 0.075, 2.6, i % 2 ? 0.35 : -0.3));
      if (on(0.2)) this.mkSinePad(at(0.2), 9.4, [M(86), M(93)].map((f) => f), 0.028, 3.0, 2.0);
    }

    // ---------- ACT 1 ARTEMIS 10–35 ----------
    if (off < 35.2) {
      pad(10.0, 5.0, [46, 53, 57, 62], 0.13, { cutoff: 980, attack: 1.5, release: 2.0 });
      sub(10.0, 4.8, 34, 0.17, 0.8, 1.4);
      // blackout 15.3–18.8 : low tension only
      sub(15.35, 3.0, 33, 0.16, 0.6, 0.5);
      if (on(15.4)) this.mkSinePad(at(15.4), 3.2, [M(50), M(57)].map((f) => f), 0.025, 0.8, 0.4);
      if (on(18.45)) this.mkSweep(at(18.45), 0.75, 0.13, 420, 3400, 0.9);
      pad(18.8, 5.4, [41, 48, 57, 60, 65], 0.14, { cutoff: 1350, attack: 0.9, release: 2.2, detune: 8 });
      sub(18.8, 5.2, 41, 0.19, 0.3, 1.2);
      pad(24.3, 5.4, [50, 57, 64, 65, 69], 0.135, { cutoff: 1100, attack: 1.5, release: 2.2 });
      sub(24.3, 5.2, 38, 0.17, 0.6, 1.3);
      pad(29.7, 5.0, [48, 55, 62, 64, 67], 0.13, { cutoff: 1050, attack: 1.4, release: 2.4 });
      sub(29.7, 4.6, 36, 0.16, 0.6, 1.4);
      // sparkling arpeggio after return
      const scale1 = [74, 77, 81, 84, 86, 89, 81, 84];
      for (let i = 0; i < 14; i++) {
        const t = 19.4 + i * 0.78;
        if (t > 23.8 && t < 24.4) continue;
        bell(t, scale1[i % scale1.length], 0.04, 2.0, (i % 2 ? 1 : -1) * 0.45);
      }
      // flute-like melody
      const mel: [number, number, number][] = [
        [24.6, 74, 0.8], [25.4, 72, 0.8], [26.2, 69, 0.9], [27.2, 65, 1.0], [28.2, 67, 0.9],
        [29.2, 69, 0.9], [30.4, 64, 1.0], [31.4, 65, 0.9], [32.6, 62, 1.4],
      ];
      for (const [t, n, d] of mel) lead(t, n, d, 0.065, -0.12);
    }

    // ---------- ACT 2 WORLD CUP 35–58 ----------
    if (off < 58.2) {
      const bpm = 120, beat = 60 / bpm, bar = beat * 4;
      const roots = [36, 43, 45, 41, 36, 43, 45, 41, 41, 43, 43];
      const chords = [[60, 64, 67, 72], [59, 62, 67, 71], [60, 64, 69, 72], [60, 65, 69, 72]];
      const start = 35.0;
      const bars = 11;
      for (let b = 0; b < bars; b++) {
        const bt = start + b * bar;
        const ch = chords[b % 4];
        const root = roots[b];
        pad(bt, bar - 0.1, ch.map((n) => n - 12), 0.055, { cutoff: 1400, attack: 0.25, release: 0.8, detune: 5 });
        // pluck 16ths
        for (let i = 0; i < 16; i++) {
          const t = bt + i * (bar / 16);
          if (t < 35.35) continue;
          const seq = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 1, 2];
          const n = ch[seq[i]];
          pluck(t, n + (i % 8 === 6 ? 12 : 0), 0.042 + (i % 4 === 0 ? 0.015 : 0), 0.24, i % 2 ? 0.32 : -0.32, 1.15);
        }
        // bass 8ths
        for (let i = 0; i < 8; i++) {
          const t = bt + i * (bar / 8);
          const offbeat = i % 2 === 1;
          const n = root + (i === 3 || i === 7 ? 7 : i === 5 ? 12 : 0);
          if (on(t)) this.mkBass(at(t), M(n), 0.2, offbeat ? 0.2 : 0.27, 300);
        }
        // drums
        for (let q = 0; q < 4; q++) {
          const t = bt + q * beat;
          if (on(t)) this.mkKick(at(t), q === 0 ? 0.5 : 0.4);
          if (b >= 1 && (q === 1 || q === 3) && on(t)) this.mkClap(at(t), 0.2, q === 1 ? -0.15 : 0.15);
        }
        for (let h = 0; h < 8; h++) {
          const t = bt + h * (beat / 2);
          if (t >= 36.0 && on(t)) this.mkHat(at(t), h % 2 ? 0.035 : 0.055, h === 7, (h % 2 ? 0.25 : -0.2));
        }
        if (b >= 5 && b <= 8) {
          for (const n of ch) pluck(bt, n + 12, 0.04, 0.42, 0, 1.5);
        }
      }
      // final fill + riser
      for (let i = 0; i < 8; i++) { const t = 57.0 + i * 0.1; if (on(t)) this.mkKick(at(t), 0.26 + i * 0.03); }
      sweep(56.2, 1.8, 0.1, 300, 2600, 1.0);
    }

    // ---------- ACT 3 ECLIPSE 58–82 ----------
    if (off < 82.2) {
      const chords3: [number, number, number[], number][] = [
        [58.2, 6.2, [48, 55, 62, 63, 67], 36],
        [64.2, 5.8, [44, 51, 55, 60, 63], 32],
        [69.8, 6.2, [53, 60, 63, 67, 72], 41],
        [75.8, 6.2, [51, 58, 62, 65, 70], 39],
      ];
      for (const [t, d, notes, subNote] of chords3) {
        pad(t, d, notes, 0.14, { cutoff: 940, attack: 2.0, release: 2.4, detune: 9 });
        sub(t, d - 0.3, subNote, 0.16, 1.0, 1.6);
      }
      if (on(58.4)) this.mkSinePad(at(58.4), 22.5, [M(84), M(91)].map((f) => f), 0.03, 4.0, 4.0);
      const bells3: [number, number][] = [[60.5, 72], [62.7, 79], [64.0, 84], [65.4, 76], [68.2, 87], [70.4, 72], [70.46, 79], [70.52, 84], [70.58, 87], [73.6, 81], [76.8, 79], [79.2, 74], [80.6, 72]];
      for (const [t, n] of bells3) bell(t, n, 0.085, 3.2, (Math.random() - 0.5) * 0.6);
      sweep(64.9, 1.1, 0.11, 300, 2800, 1.0);
      sweep(69.2, 1.15, 0.12, 280, 3000, 1.0);
      sweep(74.1, 1.2, 0.07, 400, 1800, 1.0);
      if (on(66.0)) this.mkTaiko(at(66.0), 0.55);
      if (on(70.4)) { this.mkTaiko(at(70.4), 0.6); this.mkSub(at(70.4), 1.0, 60, 0.32, 0.01, 1.2); }
      if (on(73.6)) this.mkTaiko(at(73.6), 0.3);
    }

    // ---------- ACT 4 VOYAGER 82–104 ----------
    if (off < 104.2) {
      sub(82.0, 21.6, 38, 0.13, 2.5, 3.0);
      pad(82.0, 21.2, [62, 69, 74], 0.075, { cutoff: 620, attack: 5.0, release: 4.0, detune: 5, wave: 'triangle' });
      if (on(82.4)) this.mkSinePad(at(82.4), 21.0, [M(86), M(93)].map((f) => f), 0.02, 6.0, 3.0);
      if (on(82.0)) this.mkWind(at(82.0), 21.0, 0.045, 430);
      const bells4: [number, number, number][] = [[83.4, 74, 0.07], [85.3, 81, 0.06], [88.1, 77, 0.075], [91.6, 76, 0.065], [94.2, 74, 0.07], [96.5, 69, 0.06], [98.7, 77, 0.075], [100.7, 74, 0.06], [102.3, 81, 0.055]];
      for (const [t, n, g] of bells4) bell(t, n, g, 3.6, (Math.random() - 0.5) * 0.7);
      for (const [t, p] of [[84.0, -0.5], [88.3, 0.5], [93.0, -0.35], [97.6, 0.4], [101.2, -0.3]] as [number, number][]) {
        if (on(t)) this.mkBlip(at(t), 0.035, p);
      }
      sweep(97.0, 1.9, 0.06, 380, 2400, 1.2);
    }

    // ---------- ACT 5 AI × MATH 104–130 ----------
    if (off < 131.0) {
      const start = 104.0;
      const beat = 0.6, bar = 2.4;
      const roots5 = [38, 38, 38, 36, 36, 34, 34, 45];
      const chords5 = [[50, 57, 62, 65], [50, 57, 62, 65], [50, 57, 62, 65], [48, 55, 60, 64], [48, 55, 60, 64], [46, 53, 58, 62], [46, 53, 58, 62], [45, 52, 57, 60, 64]];
      for (let b = 0; b < 8; b++) {
        const bt = start + b * bar;
        pad(bt, bar, chords5[b], 0.1 + b * 0.006, { cutoff: 800 + b * 110, attack: 0.6, release: 1.0, detune: 6 });
        sub(bt, bar - 0.2, roots5[b], 0.16, 0.2, 0.6);
      }
      // 16th arpeggio
      const arp = [62, 65, 69, 72, 74, 72, 69, 65, 67, 65, 69, 72, 74, 77, 74, 72];
      for (let i = 0; i < 140; i++) {
        const t = 104.4 + i * 0.15;
        if (t > 125.4) break;
        if (t < 104.4 || !on(t)) continue;
        const step = Math.floor((t - 104.4) / 5.9);
        const trans = [0, 0, -2, -4, -4][Math.min(4, step)] ?? 0;
        const n = arp[i % arp.length] + trans;
        const g = 0.035 + Math.min(0.03, (t - 104.4) * 0.0012);
        if (on(t)) this.mkFm(at(t), M(n), g, 0.24, i % 2 ? 0.35 : -0.35, 2.0);
      }
      // drums
      for (let i = 0; ; i++) {
        const t = 107.4 + i * beat;
        if (t > 125.9) break;
        if (on(t)) this.mkKick(at(t), i % 2 === 0 ? 0.4 : 0.3);
        if (t > 117.0 && i % 2 === 1 && on(t)) this.mkClap(at(t), 0.16, i % 4 === 1 ? -0.15 : 0.15);
      }
      for (let i = 0; ; i++) {
        const t = 111.0 + i * (beat / 4);
        if (t > 126.0) break;
        if (on(t)) this.mkHat(at(t), i % 4 === 2 ? 0.045 : 0.022, false, (i % 2 ? 0.25 : -0.25));
      }
      for (let i = 0; ; i++) {
        const t = 107.1 + i * (beat / 2) + 0.3;
        if (t > 126.0) break;
        if (on(t)) this.mkBass(at(t), M(roots5[Math.min(7, Math.floor((t - 104) / 2.4))] + (i % 4 === 3 ? 12 : 0)), 0.22, 0.2, 320);
      }
      // zero pings ascend with the six glints
      [86, 88, 89, 93, 96, 98].forEach((n, i) => bell(111.0 + i * 0.25, n, 0.085, 1.6, i % 2 ? 0.4 : -0.4));
      sweep(122.8, 6.2, 0.14, 260, 4200, 1.1);
      if (on(123.0)) this.mkSinePad(at(123.0), 6.2, [M(50), M(62), M(69), M(74)].map((f) => f), 0.06, 5.0, 0.1);
      if (on(126.4)) this.mkSweep(at(126.4), 2.8, 0.12, 2400, 160, 1.4);
    }

    // ---------- silence + heartbeat 129.2–131.2 ----------
    if (on(129.55)) this.mkHeartbeat(at(129.55), 0.5);
    if (on(130.15)) this.mkHeartbeat(at(130.15), 0.42);
    if (on(130.72)) this.mkHeartbeat(at(130.72), 0.34);

    // ---------- FINALE 131.2–147 ----------
    if (off < 154.6) {
      const f0 = 131.2, beat = 0.5, bar = 2.0;
      // detonation impact
      if (on(f0)) {
        this.mkTaiko(at(f0), 0.85);
        this.mkSub(at(f0), 1.3, M(38), 0.4, 0.01, 2.2);
        this.mkSweep(at(f0), 2.6, 0.14, 3800, 240, 0.7);
      }
      const roots = [38, 35, 43, 33, 38, 35, 43, 33];
      const chordsD = [
        [50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64],
        [50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64],
      ];
      const ost = [[62, 69, 74, 69, 66, 69, 74, 69], [59, 66, 71, 66, 62, 66, 71, 66], [59, 67, 74, 67, 62, 67, 74, 67], [61, 69, 76, 69, 64, 69, 76, 69]];
      for (let b = 0; b < 8; b++) {
        const bt = f0 + b * bar;
        pad(bt, bar - 0.05, chordsD[b], 0.15, { cutoff: 1850, attack: 0.22, release: 1.0, detune: 8 });
        sub(bt, bar - 0.3, roots[b], 0.2, 0.12, 0.7);
        for (let i = 0; i < 8; i++) {
          const t = bt + i * (beat / 2);
          pluck(t, ost[b % 4][i] + 12, 0.045, 0.22, i % 2 ? 0.35 : -0.35, 1.35);
        }
        if (on(bt)) this.mkTaiko(at(bt), 0.42);
        for (let q = 0; q < 4; q++) {
          const t = bt + q * beat;
          if (t >= 133.2 && on(t)) this.mkKick(at(t), q === 0 ? 0.45 : 0.36);
          if (t >= 135.0 && (q === 1 || q === 3) && on(t)) this.mkClap(at(t), 0.18, q === 1 ? -0.15 : 0.15);
        }
        for (let h = 0; h < 8; h++) {
          const t = bt + h * (beat / 2);
          if (t >= 135.0 && on(t)) this.mkHat(at(t), h % 2 ? 0.032 : 0.048, h === 7, h % 2 ? 0.25 : -0.2);
        }
      }
      // grand cadence hits
      for (const t of [143.2, 143.7, 144.2, 144.7, 145.2]) {
        if (on(t)) { this.mkTaiko(at(t), 0.5); this.mkKick(at(t), 0.5); }
      }
      if (on(143.2)) this.mkSweep(at(143.2), 2.4, 0.12, 2600, 400, 0.8);
      // lead melody (bells + fm)
      const melD: [number, number, number][] = [
        [133.2, 81, 0.5], [133.7, 78, 0.5], [134.2, 74, 0.5], [134.7, 78, 0.5],
        [135.2, 83, 0.5], [135.7, 81, 0.5], [136.2, 78, 0.75], [136.95, 74, 0.5],
        [137.2, 79, 0.5], [137.7, 83, 0.5], [138.2, 86, 0.75], [138.95, 83, 0.5],
        [139.2, 85, 0.5], [139.7, 81, 0.5], [140.2, 76, 0.75], [140.95, 81, 0.5],
        [141.2, 86, 0.5], [141.7, 85, 0.5], [142.2, 83, 0.5], [142.7, 78, 0.5],
        [143.2, 81, 0.5], [143.7, 78, 0.5], [144.2, 74, 0.5], [144.7, 78, 0.5],
        [145.2, 79, 0.75], [145.95, 83, 0.75], [146.7, 86, 1.6],
      ];
      for (const [t, n, d] of melD) {
        if (!on(t)) continue;
        lead(t, n, d, 0.085, 0.05);
        this.mkBell(at(t), M(n), 0.05, 1.8, -0.1);
      }
      // high shimmer arps once 2027 appears
      const hi = [86, 90, 93, 98, 93, 90];
      for (let i = 0; i < 64; i++) {
        const t = 137.4 + i * 0.25;
        if (t > 153.2) break;
        if (on(t)) bell(t, hi[i % hi.length], 0.028 + (t > 149.8 ? 0.012 : 0), 1.4, i % 2 ? 0.5 : -0.5);
      }
      pad(145.4, 6.0, [50, 57, 62, 66, 69, 74], 0.13, { cutoff: 1500, attack: 1.4, release: 4.0, detune: 9 });
      // ---- Victoria Harbour finale: impacts, brass hits and final chord (146.9–154) ----
      for (const [t, g] of [[146.98, 0.26], [147.22, 0.28], [147.78, 0.4], [148.2, 0.42], [149.0, 0.52], [150.08, 0.58], [151.12, 0.42], [151.46, 0.56], [152.25, 0.86], [153.58, 0.34]] as [number, number][]) {
        if (on(t)) { this.mkTaiko(at(t), g); this.mkKick(at(t), g * 0.9); }
      }
      if (on(149.0)) this.mkSweep(at(149.0), 1.6, 0.08, 2400, 600, 0.8);
      if (on(150.08)) this.mkSweep(at(150.08), 2.0, 0.09, 2600, 500, 0.8);
      if (on(152.25)) this.mkSweep(at(152.25), 2.5, 0.11, 3200, 240, 0.75);
      pad(150.08, 3.3, [50, 57, 62, 66, 69, 74, 78], 0.16, { cutoff: 2100, attack: 0.35, release: 1.5, detune: 9 });
      sub(150.08, 3.2, 38, 0.22, 0.1, 1.0);
      const fanfare: [number, number[]][] = [[147.78, [86, 90, 93]], [149.0, [93, 98, 102]], [150.08, [90, 93, 98]], [151.46, [93, 98, 102]], [152.25, [98, 102, 105]], [153.6, [86, 90, 93]]];
      for (const [t, ns] of fanfare) {
        ns.forEach((n, k) => bell(t + k * 0.045, n, 0.055, 2.4, k % 2 ? 0.4 : -0.4));
      }
    }
  }

  // ---------- free mode generative loop ----------
  startFreeMusic() {
    if (!this.ctx || this.freeTimer !== null) return;
    this.freeNextTime = this.ctx.currentTime + 0.25;
    const tick = () => {
      if (!this.ctx) return;
      while (this.freeNextTime < this.ctx.currentTime + 6.5) {
        this.scheduleFreeCycle(this.freeNextTime);
        this.freeNextTime += 8.0;
      }
    };
    tick();
    this.freeTimer = window.setInterval(tick, 1800);
  }
  private scheduleFreeCycle(t0: number) {
    const chords = [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]];
    const roots = [38, 35, 43, 33];
    const bells = [86, 81, 78, 74, 90, 78, 86, 81, 83, 79, 74, 81, 85, 81, 76, 74];
    for (let b = 0; b < 4; b++) {
      const bt = t0 + b * 2.0;
      this.mkPad(bt, 2.0, chords[b].map(M), 0.075, { cutoff: 1250, attack: 0.9, release: 1.8, detune: 7 });
      this.mkSub(bt, 1.7, M(roots[b]), 0.13, 0.4, 0.9);
      for (let i = 0; i < 8; i++) {
        const t = bt + i * 0.25;
        this.mkPluck(t, M(chords[b][(i * 2) % chords[b].length] + 12), 0.026, 0.5, i % 2 ? 0.4 : -0.4, 1.0);
      }
      for (let i = 0; i < 2; i++) {
        const t = bt + i * 1.0 + 0.25;
        this.mkBell(t, M(bells[(b * 4 + i * 2) % bells.length]), 0.05, 2.8, (i % 2 ? 0.45 : -0.45));
      }
      for (let h = 0; h < 4; h++) this.mkHat(bt + h * 0.5, 0.015, false, h % 2 ? 0.2 : -0.2);
    }
  }
}
