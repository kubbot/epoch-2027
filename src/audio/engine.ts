import { LEGACY_ACT1_START, LETTER, T, legacyToGlobal } from '../show/timeline';
import { mulberry32 } from '../engine/math';
import { weekAngle, weekPortraits } from '../show/weekPortraits';
import { YEAR_DUR, YEAR_INTRO, WEEK_DUR, YEAR_WEEK_START, YEAR_OUTRO_START, YEAR_WEEKS, YEAR_WEEKS_COUNT } from '../show/year2026';

import { letterBytes } from './letter';
import rise from '../assets/orchestra/rise.mp3';
import orbit from '../assets/orchestra/orbit.mp3';
import midnight from '../assets/orchestra/midnight.mp3';

// The cue boundaries are also valid entry points when the viewer skips ahead.
const MOVEMENTS = [
  { at: 0, url: rise, gain: 1.23 },
  { at: YEAR_DUR, url: orbit, gain: 1.42 },
  { at: legacyToGlobal(T.act5), url: midnight, gain: 1.43 },
];
const musicFiles = new Map<number, Promise<ArrayBuffer>>();
function movement(index: number) {
  let bytes = musicFiles.get(index);
  if (!bytes) {
    bytes = fetch(MOVEMENTS[index].url).then(res => {
      if (!res.ok) throw new Error('Score unavailable');
      return res.arrayBuffer();
    }).catch(error => { musicFiles.delete(index); throw error; });
    musicFiles.set(index, bytes);
  }
  return bytes;
}

export function preloadOverture() { return movement(0); }

export interface SfxOpts { size?: number; pan?: number; pitch?: number; duration?: number; }

const M = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  ctx: AudioContext | null = null;
  muted = false;
  private master!: GainNode;
  private backing!: GainNode;
  private speech!: AnalyserNode;
  private waveform = new Float32Array(512);
  private orchestra = new Map<number, Promise<AudioBuffer | null>>();
  private fallback!: GainNode;
  private recordings = new Map<number, Promise<AudioBuffer | null>>();
  private generation = 0;

  get voiceLevel(): number {
    if (!this.speech || !this.scoreActive || this.ctx?.state !== 'running') return 0;
    this.speech.getFloatTimeDomainData(this.waveform);
    let energy = 0;
    for (const sample of this.waveform) energy += sample * sample;
    return Math.sqrt(energy / this.waveform.length);
  }

  private recording(index: number) {
    let pending = this.recordings.get(index);
    if (!pending) {
      const ctx = this.ctx!;
      pending = letterBytes(index).then(bytes => ctx.decodeAudioData(bytes))
        .catch(() => { this.recordings.delete(index); return null; });
      this.recordings.set(index, pending);
    }
    return pending;
  }

  // Also used by the offline mixing check before advancing its sample clock.
  async prepareNarration() {
    if (!this.ctx) return;
    await Promise.all([...LETTER.map((_, i) => this.recording(i)), ...MOVEMENTS.map((_, i) => this.movementBuffer(i))]);
  }

  private movementBuffer(index: number) {
    let pending = this.orchestra.get(index);
    if (!pending) {
      const ctx = this.ctx!;
      pending = movement(index).then(bytes => ctx.decodeAudioData(bytes.slice(0)))
        .catch(() => { this.orchestra.delete(index); return null; });
      this.orchestra.set(index, pending);
    }
    return pending;
  }

  private queueOrchestra(base: number, offset: number) {
    const ctx = this.ctx!, generation = this.generation;
    const fallback = this.fallback.gain;
    MOVEMENTS.forEach(({ at, gain }, i) => {
      const end = MOVEMENTS[i + 1]?.at ?? legacyToGlobal(T.free);
      if (offset >= end) return;
      void this.movementBuffer(i).then(buffer => {
        if (!buffer || generation !== this.generation) return;
        const onset = base + at, when = Math.max(ctx.currentTime, onset);
        const skip = when - onset;
        const duration = Math.min(buffer.duration, end - at) - skip;
        if (duration < .1) return;
        const source = ctx.createBufferSource();
        const level = ctx.createGain();
        source.buffer = buffer;
        source.connect(level).connect(this.backing);
        level.gain.setValueAtTime(skip > .08 ? 0 : gain, when);
        level.gain.linearRampToValueAtTime(gain, when + Math.min(.09, duration * .2));
        level.gain.setValueAtTime(gain, when + duration - Math.min(duration * .5, i === 2 ? .45 : .05));
        level.gain.linearRampToValueAtTime(0, when + duration);
        // Keep the synthesized part only where the recorded movement is missing.
        fallback.setTargetAtTime(0, when, .017);
        fallback.setTargetAtTime(1, when + duration - .03, .065);
        source.start(when, skip, duration);
        this.track(source);
      });
    });
  }

  private queueLetter(base: number, offset: number) {
    const ctx = this.ctx!;
    const generation = this.generation;
    this.queueOrchestra(base, offset);
    LETTER.forEach(({ at, until }, index) => {
      if (until <= offset) return;
      void this.recording(index).then(buffer => {
        if (!buffer || generation !== this.generation) return;
        const onset = base + at;
        const now = ctx.currentTime;
        const when = Math.max(now, onset);
        const skip = when - onset;
        const duration = Math.min(buffer.duration, until - at) - skip;
        if (duration < .1) return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.speech);
        this.track(source);
        source.start(when, skip, duration);
        // A separate gain keeps live music automation independent of narration.
        const gain = this.backing.gain;
        gain.setTargetAtTime(.46, Math.max(now, when - .07), .055);
        gain.setTargetAtTime(1, when + duration - .04, .13);
      });
    });
  }
  private comp!: DynamicsCompressorNode;
  private convolver!: ConvolverNode;
  private wet!: GainNode;
  private music!: GainNode;
  private musicSend!: GainNode;
  private sfxBus!: GainNode;
  private sfxSend!: GainNode;
  private noise!: AudioBuffer;
  private voices = new Set<AudioScheduledSourceNode>();
  private random = mulberry32(2027);
  private scoreActive = false;
  private desiredRunning = false;
  private stateChange: Promise<void> | null = null;
  private popWindow = -1;
  private popCount = 0;
  private notes: { at: number; play: () => void }[] = [];
  private scoreTimer: number | null = null;
  private freeTimer: number | null = null;
  private freeNextTime = 0;
  private showBase = 0;
  private yearBase = 0;
  private yearEndCtx = 0;

  get ready() { return !!this.ctx; }

  init() {
    if (this.ctx) return;
    const AC: typeof AudioContext = (window as unknown as { AudioContext: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.buildGraph();
  }

  private buildGraph() {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.82;
    this.backing = ctx.createGain();
    this.backing.connect(this.master);
    this.speech = ctx.createAnalyser();
    this.speech.fftSize = this.waveform.length;
    this.speech.connect(this.master);
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -15;
    this.comp.knee.value = 22;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.006;
    this.comp.release.value = 0.22;
    this.master.connect(this.comp);
    // Summed launches can arrive in the same audio block. Keep quiet detail
    // linear, round off the very fastest transients before the output.
    const headroom = ctx.createGain();
    headroom.gain.value = 0.5;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = i / 1024 - 2;
      return Math.abs(x) <= 0.55 ? x : Math.sign(x) * (0.55 + 0.35 * Math.tanh((Math.abs(x) - 0.55) / 0.35));
    });
    this.comp.connect(headroom).connect(ceiling).connect(ctx.destination);

    // reverb impulse (warm, 2.8s)
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * 2.8);
    const ir = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        const n = this.random() * 2 - 1;
        lp = lp * 0.62 + n * 0.38;
        d[i] = lp * Math.pow(1 - k, 2.6) * (k < 0.012 ? k / 0.012 : 1);
      }
    }
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = ir;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.42;
    this.convolver.connect(this.wet);
    this.wet.connect(this.backing);

    // SFX noise buffer
    const nlen = Math.floor(rate * 2.0);
    this.noise = ctx.createBuffer(1, nlen, rate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = this.random() * 2 - 1;

    this.replaceBuses();
  }

  private replaceBuses() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const old = [this.music, this.musicSend, this.sfxBus, this.sfxSend, this.fallback].filter(Boolean) as GainNode[];
    for (const g of old) {
      try {
        g.gain.cancelScheduledValues(ctx.currentTime);
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        window.setTimeout(() => { try { g.disconnect(); } catch { /* ignore */ } }, 400);
      } catch { /* ignore */ }
    }
    const mk = (mix: number, procedural = false): [GainNode, GainNode] => {
      const bus = ctx.createGain();
      bus.gain.value = 1;
      const output = procedural ? bus.connect(this.fallback) : bus;
      output.connect(this.backing);
      const send = ctx.createGain();
      send.gain.value = mix;
      output.connect(send);
      send.connect(this.convolver);
      return [bus, send];
    };
    this.fallback = ctx.createGain();
    [this.music, this.musicSend] = mk(0.72, true);
    [this.sfxBus, this.sfxSend] = mk(0.44);
  }

  unlock() {
    this.init();
    return this.resume();
  }

  // A short hold can end before suspend() resolves. Check the actual state
  // *after* the preceding command, or a quick release can strand the score.
  private setRunning(running: boolean) {
    this.desiredRunning = running;
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    const apply = async () => {
      if (running !== this.desiredRunning || ctx.state === 'closed') return;
      try {
        if (running && ctx.state !== 'running') await ctx.resume();
        if (!running && ctx.state === 'running') await ctx.suspend();
      } catch { /* Visual playback remains available if audio is blocked. */ }
    };
    // Autoplay may leave the first resume() pending until a gesture.
    // Retry in the gesture itself, without queuing behind that promise.
    const retry = running && ctx.state === 'suspended';
    const next = this.stateChange && !retry ? this.stateChange.then(apply) : apply();
    this.stateChange = next;
    return next.finally(() => {
      if (this.stateChange === next) this.stateChange = null;
    });
  }
  pause() { return this.setRunning(false); }
  resume() { return this.setRunning(true); }
  setMuted(m: boolean) {
    this.muted = m;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0 : 0.82, this.ctx.currentTime, 0.04);
  }

  // Free mode can run indefinitely. Release the native nodes as they finish,
  // and include all delayed sparkles/echoes in a restart or a debug seek.
  private track(...sources: AudioScheduledSourceNode[]) {
    for (const source of sources) {
      this.voices.add(source);
      source.onended = () => { this.voices.delete(source); };
    }
  }

  stopAll() {
    ++this.generation;
    this.scoreActive = false;
    if (this.ctx) {
      this.backing.gain.cancelScheduledValues(this.ctx.currentTime);
      this.backing.gain.setValueAtTime(1, this.ctx.currentTime);
    }
    this.notes.length = 0;
    this.clearScoreTimer();
    this.popWindow = -1;
    this.popCount = 0;
    if (this.freeTimer !== null) { clearInterval(this.freeTimer); this.freeTimer = null; }
    for (const v of this.voices) { try { v.stop(); } catch { /* ignore */ } }
    this.voices.clear();
    if (!this.ctx) return;
    this.replaceBuses();
  }

  /** Absolute score position, including the pre-roll. Keep a silent fallback
   * for a device that refuses Web Audio. Suspending the context pauses both. */
  scoreTime(phase: 'year' | 'main'): number | null {
    if (!this.scoreActive || this.ctx?.state !== 'running') return null;
    return this.ctx.currentTime - (phase === 'year' ? this.yearBase : this.showBase);
  }

  duck(amount: number, seconds = 0.6) {
    if (!this.ctx) return;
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
    this.track(o);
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
        osc.connect(filt); osc.start(t); osc.stop(t + dur + release + 0.1); this.track(osc);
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
      osc.connect(g); g.connect(this.music); osc.start(t); osc.stop(t + dur + release + 0.1); this.track(osc);
    }
  }
  private mkBell(t: number, freq: number, gain: number, decay = 2.2, pan = 0, dest?: AudioNode) {
    const ctx = this.ctx!;
    const bus = dest ?? this.music;
    const out = this.pan(pan, bus);
    const partials = [1, 2.0, 2.76, 4.07, 5.43];
    const weights = [1, 0.36, 0.2, 0.11, 0.06];
    for (let k = 0; k < partials.length; k++) {
      if (freq * partials[k] >= Math.min(11500, ctx.sampleRate * 0.45)) break;
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq * partials[k];
      const g = ctx.createGain();
      const d = decay / (1 + k * 0.55);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain * weights[k], t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + d + 0.05); this.track(osc);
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
    this.track(osc, osc2);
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
    this.track(car, mod);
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
    this.track(o1, o2);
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
    this.track(saw, sine);
  }
  private mkKick(t: number, gain: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const out = dest ?? this.music;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(138, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3); this.track(o);
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(gain * 0.22, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.04); this.track(n);
  }
  private mkTaiko(t: number, gain: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(104, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.32);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.65); this.track(o);
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(gain * 0.55, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    n.connect(lp); lp.connect(ng); ng.connect(this.music); n.start(t); n.stop(t + 0.32); this.track(n);
  }
  private mkHat(t: number, gain: number, open = false, pan = 0) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.playbackRate.value = 1.3;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7600;
    const g = ctx.createGain(); const d = open ? 0.18 : 0.035;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.connect(hp); hp.connect(g); g.connect(out); n.start(t, this.random() * 1.2); n.stop(t + d + 0.02); this.track(n);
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
      n.connect(bp); bp.connect(g); g.connect(out); n.start(tt, this.random()); n.stop(tt + 0.16); this.track(n);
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
    src.start(t); src.stop(t + dur + 0.35); this.track(src);
  }
  private mkWind(t: number, dur: number, gain: number, freq = 420) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = freq; lp.Q.value = 0.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.35); g.gain.linearRampToValueAtTime(gain * 0.7, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.0);
    src.connect(lp); lp.connect(g); g.connect(this.music); src.start(t); src.stop(t + dur + 1.1); this.track(src);
  }
  private mkHeartbeat(t: number, gain: number) {
    const ctx = this.ctx!;
    for (let i = 0; i < 2; i++) {
      const tt = t + i * 0.27;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(64, tt); o.frequency.exponentialRampToValueAtTime(40, tt + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(gain * (i === 0 ? 1 : 0.72), tt + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.3);
      o.connect(g); g.connect(this.music); o.start(tt); o.stop(tt + 0.34); this.track(o);
    }
  }
  private mkBlip(t: number, gain: number, pan = 0) {
    const ctx = this.ctx!;
    const out = this.pan(pan, this.music);
    [1320, 1760].forEach((f, i) => {
      const tt = t + i * 0.09;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(gain, tt + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.1);
      o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.12); this.track(o);
    });
  }

  // ================= SFX =================
  sfx(name: string, opts: SfxOpts = {}) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    this.scheduleSfx(name, opts, ctx.currentTime + 0.006);
  }

  private scheduleSfx(name: string, opts: SfxOpts, t: number) {
    const ctx = this.ctx!;
    const bus = this.sfxBus;
    const size = Math.max(0.15, opts.size ?? 1);
    // A crossette can send dozens of coincident child pops. Keep a handful
    // of separate sparks instead of a phase-locked spike on one audio block.
    if (name === 'pop' && size <= 0.4) {
      if (t - this.popWindow > 0.018) { this.popWindow = t; this.popCount = 0; }
      if (this.popCount >= 5) return;
      t += this.popCount++ * 0.012;
    }
    const pan = opts.pan ?? 0;
    const out = this.pan(pan, bus);
    const mkNoise = (dur: number, type: BiquadFilterType, freq: number, gain: number, q = 0.8,
      attack = 0.005, fEnd?: number, delay = 0, dest = out) => {
      const start = t + delay;
      const n = ctx.createBufferSource(); n.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, start); f.Q.value = q;
      if (fEnd) f.frequency.exponentialRampToValueAtTime(fEnd, start + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(gain, start + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      n.connect(f); f.connect(g); g.connect(dest);
      n.start(start, this.random() * Math.max(0, this.noise.duration - dur));
      n.stop(start + dur + 0.05);
      this.track(n);
    };
    const thump = (f0: number, f1: number, dur: number, gain: number, delay = 0) => {
      const start = t + delay;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, start); o.frequency.exponentialRampToValueAtTime(f1, start + dur * 0.55);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(gain, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g); g.connect(out); o.start(start); o.stop(start + dur + 0.05);
      this.track(o);
    };
    switch (name) {
      case 'boom':
      case 'bigboom': {
        // Crack first, then the shell's body and bass pressure. A pair of
        // different returns across the water widen the tail without phase cancellation.
        const large = name === 'bigboom';
        const s = Math.min(1.65, Math.pow(size, 0.68));
        const spread = 0.94 + this.random() * 0.12;
        mkNoise(0.092, 'bandpass', 2200 * spread, (large ? 0.32 : 0.18) * s, 0.65, 0.002, 700);
        thump((large ? 128 : 165) * spread, 42, large ? 0.78 : 0.43, (large ? 0.35 : 0.28) * s, 0.012);
        mkNoise(large ? 1.42 : 0.68, 'lowpass', 1450 * spread, (large ? 0.71 : 0.46) * s, 0.75, 0.012, 155, 0.018);
        if (large) {
          thump(74, 32, 1.32, 0.24 * s, 0.046);
          mkNoise(1.44, 'highpass', 3700, 0.048 * s, 0.55, 0.12);
          mkNoise(0.73, 'lowpass', 920, 0.33 * s, 0.56, 0.013, 240, 0.188 + pan * 0.042, this.pan(-0.66, bus));
          mkNoise(1.23, 'lowpass', 630, 0.24 * s, 0.56, 0.038, 180, 0.345 - pan * 0.057, this.pan(0.62, bus));
        }
        break;
      }
      case 'charge': {
        const p = Math.max(0.5, Math.min(2, opts.pitch ?? 1));
        this.mkBell(t, M(74) * p, 0.052 * size, p >= 2 ? 0.9 : 0.36, pan, bus);
        break;
      }
      case 'pop': {
        const p = opts.pitch ?? (0.83 + this.random() * 0.34);
        thump(420 * p, 120 * p, 0.09, 0.1 * size);
        mkNoise(0.05, 'highpass', 2600, 0.07 * size, 0.6);
        break;
      }
      case 'crackle': {
        for (let i = 0; i < 12; i++) {
          const tt = t + this.random() * 0.8;
          const n = ctx.createBufferSource(); n.buffer = this.noise;
          const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3000 + this.random() * 2400; hp.Q.value = 0.7;
          const g = ctx.createGain(); const d = 0.025 + this.random() * 0.05;
          g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime((0.05 + this.random() * 0.07) * size, tt + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, tt + d);
          n.connect(hp); hp.connect(g); g.connect(out); n.start(tt, this.random()); n.stop(tt + d + 0.02); this.track(n);
        }
        break;
      }
      case 'shimmer': {
        for (let i = 0; i < 8; i++) {
          const tt = t + i * 0.07 + this.random() * 0.06;
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2200 + this.random() * 3200;
          const g = ctx.createGain(); const d = 0.5 + this.random() * 0.7;
          g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(0.03 * size, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + d);
          o.connect(g); g.connect(out); o.start(tt); o.stop(tt + d + 0.05); this.track(o);
        }
        break;
      }
      case 'fizz': {
        mkNoise(0.8, 'highpass', 4200, 0.09 * size, 0.6, 0.06);
        break;
      }
      case 'whoosh': {
        // The mortar has a physical hit at ignition. The air noise rises and
        // thins out before detonation, leaving the upper register clear.
        const flight = Math.max(0.18, Math.min(1.65, opts.duration ?? 0.78));
        if (flight >= 0.45) {
          thump(188, 67, 0.155, 0.08 * size);
          mkNoise(0.18, 'lowpass', 1000, 0.19 * size, 0.72, 0.005, 310);
        }
        mkNoise(flight * 0.94, 'bandpass', 460, 0.112 * size, 2.6, flight * 0.5, 2300);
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
  // Plan the entire composition once in absolute AudioContext seconds, but
  // create only the next eight seconds of native nodes. The timer never sets
  // a note's timestamp. While suspended currentTime (and the window) freeze.
  private note<Args extends unknown[]>(play: (at: number, ...args: Args) => void, at: number, ...args: Args) {
    this.notes.push({ at, play: () => play.call(this, at, ...args) });
  }

  private clearScoreTimer() {
    if (this.scoreTimer !== null) clearInterval(this.scoreTimer);
    this.scoreTimer = null;
  }

  private pumpMusic() {
    const now = this.ctx!.currentTime;
    while (this.notes.length && this.notes[this.notes.length - 1].at <= now + 8) {
      const note = this.notes.pop()!;
      // Do not replay a backlog if the OS has stalled the browser.
      if (note.at >= now - 0.1) note.play();
    }
    if (!this.notes.length) this.clearScoreTimer();
  }

  private startQueue() {
    this.notes.sort((a, b) => b.at - a.at);
    this.pumpMusic();
    if (this.notes.length) this.scoreTimer = window.setInterval(() => this.pumpMusic(), 1500);
  }

  /** Start the 2026 week-by-week chapter and queue the main show (from Act 1) to begin seamlessly when it ends. */
  startYearScore(offset = 0, lead = 0.16) {
    if (!this.ctx) return;
    this.stopAll();
    this.scoreActive = true;
    this.random = mulberry32(2026);
    this.yearBase = this.ctx.currentTime + lead - offset;
    this.yearEndCtx = this.yearBase + YEAR_DUR;
    this.queueLetter(this.yearBase, offset);
    this.scheduleYearScore(this.yearBase, offset);
    // legacy Act 1 starts at t=10 exactly at yearEndCtx
    this.showBase = this.yearEndCtx - LEGACY_ACT1_START;
    this.scheduleScore(this.showBase, LEGACY_ACT1_START);
    this.startQueue();
  }

  private scheduleYearScore(base: number, off: number) {
    const at = (t: number) => base + t;
    const on = (t: number) => t >= off - 0.0001;
    const beat = WEEK_DUR / 2; // 0.64s -> one week = 2 beats
    const chords: number[][] = [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]];
    const roots = [38, 35, 43, 33];
    const outroT = YEAR_OUTRO_START;

    // intro swell
    if (on(0.1)) {
      this.note(this.mkSub, at(0.1), YEAR_INTRO + 0.4, M(38), 0.17, 1.4, 1.2);
      this.note(this.mkPad, at(0.25), YEAR_INTRO - 0.5, [50, 57, 62, 66, 69].map(M), 0.13, { cutoff: 900, attack: 1.6, release: 1.6 });
    }
    if (on(0.2)) this.note(this.mkSweep, at(0.2), 2.68, 0.066, 220, 1600, 1.0);
    // The hand crosses four seams. Each sector leaves one overtone behind.
    [62, 69, 76, 78, 86].forEach((n, q) => {
      const t = 0.2 + 0.67 * q;
      if (on(t)) this.note(this.mkBell, at(t), M(n), q === 4 ? 0.074 : 0.048, 1.8, 0.58 * Math.sin(q * Math.PI / 2));
    });

    // month chords + sub
    for (let m = 0; m < 12; m++) {
      const first = YEAR_WEEKS.findIndex((w) => w.month === m + 1);
      const count = YEAR_WEEKS.filter((w) => w.month === m + 1).length;
      if (first < 0) continue;
      const tM = YEAR_INTRO + first * WEEK_DUR;
      const dur = count * WEEK_DUR;
      const ch = chords[m % 4];
      const start = Math.max(tM, off);
      const left = tM + dur - start;
      if (left > 0.55) {
        this.note(this.mkPad, at(start), left - 0.1, ch.map(M), 0.09 + m * 0.003, { cutoff: 800 + m * 40, attack: Math.min(0.5, left / 2), release: 1.4, detune: 7 });
        this.note(this.mkSub, at(start), left - 0.3, M(roots[m % 4]), 0.112, 0.2, 0.7);
      }
      if (on(tM) && weekPortraits[first].mood !== 'quiet') {
        this.note(this.mkBell, at(tM), M(ch[ch.length - 1] + 12), 0.065, 2.0, (m % 2 ? 0.4 : -0.4));
        this.note(this.mkTaiko, at(tM), 0.26);
      }
    }

    // Follow the *same* editorial choices as the picture, especially when
    // a quiet week interrupts an energetic run of sports or science stories.
    for (let i = 0; i < YEAR_WEEKS_COUNT; i++) {
      const w = YEAR_WEEKS[i];
      const { mood } = weekPortraits[i];
      const tW = YEAR_WEEK_START(i);
      if (tW + WEEK_DUR <= off) continue;
      const pan = Math.sin(weekAngle(i)) * 0.58;
      const chord = chords[(w.month - 1) % 4];
      const n = chord[(i + 2) % chord.length] + 12;
      if (mood === 'quiet') {
        // No percussive downbeat or ornamental bell. Let the empty beat read.
        if (on(tW)) this.note(this.mkSinePad, at(tW), 0.8, [M(chord[1]), M(chord[2])], 0.05, 0.38, 0.42);
        continue;
      }
      if (w.week === 47) {
        for (const [dt, p] of [[0.05, -0.68], [1, 0.68]]) {
          if (on(tW + dt)) this.note(this.mkBlip, at(tW + dt), 0.048, p);
        }
        continue;
      }
      if (on(tW)) {
        this.note(this.mkPluck, at(tW), M(n), 0.055, 0.32, pan, 1.05);
        if (mood === 'joy') this.note(this.mkKick, at(tW), 0.22);
        if (i >= 36) this.note(this.mkBass, at(tW), M(roots[(w.month - 1) % 4]), 0.36, 0.14, 300);
      }
      const blossom = tW + 0.18;
      if (on(blossom)) {
        if (mood === 'hope') this.note(this.mkLead, at(blossom), M(chord[3] + 12), 0.57, 0.06, pan / 2);
        else this.note(this.mkBell, at(blossom), M(n + 12), w.major ? 0.065 : 0.043, 1.25, pan / 2);
      }
      if (mood === 'joy' && on(tW + beat)) this.note(this.mkClap, at(tW + beat), 0.11, -pan);
      if (i < 18) continue;
      for (let k = 1; k < 4; k++) {
        const t = tW + k * WEEK_DUR / 4;
        if (!on(t)) continue;
        const tone = chord[(k + i) % chord.length] + 12;
        if (mood === 'wonder' && k === 2) this.note(this.mkFm, at(t), M(tone + 12), 0.035, 0.44, -pan, 0.8);
        else this.note(this.mkPluck, at(t), M(tone), 0.036, 0.26, k % 2 ? 0.3 : -0.3, 1.05);
        if (i >= 24 && mood === 'joy') this.note(this.mkHat, at(t), 0.034, k === 3, -pan);
      }
    }

    // 53 → 1. The panning shrinks with the radii, then one broad D major
    // chord opens at the last flash, followed by a breath before the moon.
    if (on(outroT)) this.note(this.mkSweep, at(outroT), 1.89, 0.13, 260, 2800);
    [62, 69, 76, 78, 86, 90].forEach((n, i) => {
      const t = outroT + 0.12 + 0.32 * i;
      if (on(t)) this.note(this.mkBell, at(t), M(n), 0.048, 1.35, (i % 2 ? 1 : -1) * (0.7 - i * 0.13));
    });
    if (on(outroT + 2)) {
      const hit = at(outroT + 2);
      this.note(this.mkTaiko, hit, 0.33);
      this.note(this.mkSub, hit, 1.2, M(38), 0.18, 0.06, 1.1);
      this.note(this.mkPad, hit, 1.7, [50, 57, 62, 66, 69, 74].map(M), 0.16, { cutoff: 1700, attack: 0.18, release: 1.16, detune: 8 });
    }
  }

  startScore(offset = 0, lead = 0.14) {
    if (!this.ctx) return;
    this.stopAll();
    this.scoreActive = true;
    this.random = mulberry32(2026);
    this.showBase = this.ctx.currentTime + lead - offset;
    this.queueLetter(this.showBase - legacyToGlobal(0), legacyToGlobal(offset));
    this.scheduleScore(this.showBase, offset);
    this.startQueue();
  }

  private scheduleScore(base: number, off: number) {
    const at = (t: number) => base + t;
    const on = (t: number) => t >= off - 0.0001;
    // A direct chapter entry can land halfway through a held chord.
    // Reopen just its remaining sustain without replaying the attack accents.
    const pad = (t: number, dur: number, notes: number[], gain: number, o?: Parameters<AudioEngine['mkPad']>[4]) => {
      const left = t + dur - Math.max(t, off);
      if (left > 0.12) this.note(this.mkPad, at(Math.max(t, off)), left, notes.map(M), gain, { ...o, attack: Math.min(left / 2, on(t) ? o?.attack ?? 1.4 : 0.15) });
    };
    const sub = (t: number, dur: number, note: number, gain: number, a = 0.4, r = 1.2) => {
      const left = t + dur - Math.max(t, off);
      if (left > 0.12) this.note(this.mkSub, at(Math.max(t, off)), left, M(note), gain, Math.min(left / 2, on(t) ? a : 0.14), r);
    };
    const bell = (t: number, note: number, gain: number, decay = 2.4, pan = 0) => { if (on(t)) this.note(this.mkBell, at(t), M(note), gain, decay, pan); };
    const pluck = (t: number, note: number, gain: number, decay = 0.3, pan = 0, bright = 1) => { if (on(t)) this.note(this.mkPluck, at(t), M(note), gain, decay, pan, bright); };
    const lead = (t: number, note: number, dur: number, gain: number, pan = 0) => { if (on(t)) this.note(this.mkLead, at(t), M(note), dur, gain, pan); };
    const sweep = (t: number, dur: number, gain: number, f0: number, f1: number, q = 1.1) => { if (on(t)) this.note(this.mkSweep, at(t), dur, gain, f0, f1, q); };

    // ---------- PROLOGUE 0–10 ----------
    if (off < 10.2) {
      sub(0.15, 8.8, 38, 0.2, 1.8, 2.2);
      pad(0.4, 8.2, [50, 57, 64, 65], 0.17, { cutoff: 760, attack: 2.4, release: 2.4 });
      sweep(6.4, 3.4, 0.07, 240, 1500);
      [74, 69, 77, 72, 81, 76].forEach((n, i) => bell(2.1 + i * 1.05 + (i > 2 ? 0.2 : 0), n, 0.075, 2.6, i % 2 ? 0.35 : -0.3));
      if (on(0.2)) this.note(this.mkSinePad, at(0.2), 9.4, [M(86), M(93)].map((f) => f), 0.028, 3.0, 2.0);
    }

    // ---------- ACT 1 ARTEMIS 10–35 ----------
    if (off < 35.2) {
      pad(10.0, 5.0, [46, 53, 57, 62], 0.13, { cutoff: 980, attack: 1.5, release: 2.0 });
      sub(10.0, 4.8, 34, 0.17, 0.8, 1.4);
      // blackout 15.3–18.8 : low tension only
      sub(15.35, 3.0, 33, 0.16, 0.6, 0.5);
      if (on(15.4)) this.note(this.mkSinePad, at(15.4), 3.2, [M(50), M(57)].map((f) => f), 0.025, 0.8, 0.4);
      if (on(18.45)) this.note(this.mkSweep, at(18.45), 0.75, 0.13, 420, 3400, 0.9);
      pad(18.8, 5.4, [41, 48, 57, 60, 65], 0.14, { cutoff: 1350, attack: 0.9, release: 2.2, detune: 8 });
      sub(18.8, 5.2, 41, 0.19, 0.3, 1.2);
      pad(24.3, 5.4, [50, 57, 64, 65, 69], 0.135, { cutoff: 1100, attack: 1.5, release: 2.2 });
      sub(24.3, 5.2, 38, 0.17, 0.6, 1.3);
      pad(29.7, 5.0, [48, 55, 62, 64, 67], 0.13, { cutoff: 1050, attack: 1.4, release: 2.4 });
      sub(29.7, 4.6, 36, 0.16, 0.6, 1.4);
      // A single response across the stereo field when telemetry resumes.
      if (on(18.95)) this.note(this.mkBlip, at(18.95), 0.052, 0.36);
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
          if (t < 35.35 || (t >= 44.5 && t < 45.5)) continue;
          const seq = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 1, 2];
          const n = ch[seq[i]];
          pluck(t, n + (i % 8 === 6 ? 12 : 0), 0.042 + (i % 4 === 0 ? 0.015 : 0), 0.24, i % 2 ? 0.32 : -0.32, 1.15);
        }
        // bass 8ths
        for (let i = 0; i < 8; i++) {
          const t = bt + i * (bar / 8);
          const offbeat = i % 2 === 1;
          const n = root + (i === 3 || i === 7 ? 7 : i === 5 ? 12 : 0);
          if (on(t)) this.note(this.mkBass, at(t), M(n), 0.2, offbeat ? 0.2 : 0.27, 300);
        }
        // drums
        for (let q = 0; q < 4; q++) {
          const t = bt + q * beat;
          if (on(t) && t !== 45) this.note(this.mkKick, at(t), q === 0 ? 0.43 : 0.36);
          if (b >= 1 && (q === 1 || q === 3) && on(t)) this.note(this.mkClap, at(t), 0.2, q === 1 ? -0.15 : 0.15);
        }
        for (let h = 0; h < 8; h++) {
          const t = bt + h * (beat / 2);
          if (t >= 36.0 && on(t)) this.note(this.mkHat, at(t), h % 2 ? 0.035 : 0.055, h === 7, (h % 2 ? 0.25 : -0.2));
        }
        if (b >= 6 && b <= 8) {
          for (const n of ch) pluck(bt, n + 12, 0.04, 0.42, 0, 1.5);
        }
      }
      // Crowd answer as the number locks. Leave a beat open for
      // the first salute instead of doubling the kick with the explosion.
      if (on(42.5)) this.note(this.mkClap, at(42.5), 0.165, -0.66);
      if (on(42.62)) this.note(this.mkClap, at(42.62), 0.137, 0.66);
      // final fill + riser
      for (let i = 0; i < 8; i++) { const t = 57.0 + i * 0.1; if (on(t)) this.note(this.mkKick, at(t), 0.26 + i * 0.03); }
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
      if (on(58.4)) this.note(this.mkSinePad, at(58.4), 22.5, [M(84), M(91)].map((f) => f), 0.03, 4.0, 4.0);
      // Two small glints on opposite limbs, then widely spaced coronas.
      bell(60.5, 72, 0.052, 3.2, -0.2);
      bell(63, 91, 0.092, 3.6, -0.5);
      bell(63.08, 84, 0.056, 2.6, -0.38);
      sweep(64.8, 1.18, 0.104, 300, 2800);
      for (const t of [66, 71.55]) {
        if (on(t)) this.note(this.mkTaiko, at(t), 0.34);
        bell(t + 0.18, 72, 0.062, 3.2, -0.25);
        bell(t + 0.28, 79, 0.056, 3.2, 0.25);
      }
      sweep(70.3, 1.2, 0.108, 280, 3100);
      bell(73.9, 87, 0.094, 3.8, 0.54);
      bell(73.98, 79, 0.055, 2.8, 0.32);
      bell(77.2, 74, 0.056, 2.4, 0);
      bell(80.6, 72, 0.046, 2.2, -0.22);
    }

    // ---------- ACT 4 VOYAGER 82–104 ----------
    if (off < 104.2) {
      sub(82.0, 21.6, 38, 0.13, 2.5, 3.0);
      pad(82.0, 21.2, [62, 69, 74], 0.075, { cutoff: 620, attack: 5.0, release: 4.0, detune: 5, wave: 'triangle' });
      if (on(82.4)) this.note(this.mkSinePad, at(82.4), 21.0, [M(86), M(93)].map((f) => f), 0.02, 6.0, 3.0);
      if (on(82.0)) this.note(this.mkWind, at(82.0), 21.0, 0.045, 430);
      const bells4: [number, number, number][] = [[83.4, 74, 0.07], [85.3, 81, 0.06], [88.5, 77, 0.062], [91.6, 76, 0.065], [94.2, 74, 0.07], [98.7, 77, 0.075], [100.7, 74, 0.06], [102.3, 81, 0.055]];
      for (const [t, n, g] of bells4) bell(t, n, g, 3.6, (this.random() - 0.5) * 0.7);
      for (const [t, p] of [[84.0, -0.5], [88.5, 0.5], [92.7, -0.35], [101.2, -0.3]] as [number, number][]) {
        if (on(t)) this.note(this.mkBlip, at(t), 0.035, p);
      }
      for (let i = 0; i < 6; i++) {
        const t = 96 + 0.35 * i;
        if (on(t)) this.note(this.mkFm, at(t), M(74 + i * 2), 0.05 - i * 0.004, 0.23, -0.62 + i * 0.24, 0.5);
      }
      sweep(97.75, 1.45, 0.053, 380, 2400, 1.2);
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
      const tracing = (t: number) => t >= 114.55 && t < 117.94;
      // 16th arpeggio
      const arp = [62, 65, 69, 72, 74, 72, 69, 65, 67, 65, 69, 72, 74, 77, 74, 72];
      for (let i = 0; i < 140; i++) {
        const t = 104.4 + i * 0.15;
        if (t > 125.4) break;
        if (tracing(t) || !on(t)) continue;
        const step = Math.floor((t - 104.4) / 5.9);
        const trans = [0, 0, -2, -4, -4][Math.min(4, step)] ?? 0;
        const n = arp[i % arp.length] + trans;
        const g = 0.035 + Math.min(0.03, (t - 104.4) * 0.0012);
        if (on(t)) this.note(this.mkFm, at(t), M(n), g, 0.24, i % 2 ? 0.35 : -0.35, 2.0);
      }
      // drums
      for (let i = 0; ; i++) {
        const t = 107.4 + i * beat;
        if (t > 125.9) break;
        if (tracing(t)) continue;
        if (on(t)) this.note(this.mkKick, at(t), i % 2 === 0 ? 0.4 : 0.3);
        if (t > 117.0 && i % 2 === 1 && on(t)) this.note(this.mkClap, at(t), 0.16, i % 4 === 1 ? -0.15 : 0.15);
      }
      for (let i = 0; ; i++) {
        const t = 111.0 + i * (beat / 4);
        if (t > 126.0) break;
        if (tracing(t)) continue;
        if (on(t)) this.note(this.mkHat, at(t), i % 4 === 2 ? 0.045 : 0.022, false, (i % 2 ? 0.25 : -0.25));
      }
      for (let i = 0; ; i++) {
        const t = 107.1 + i * (beat / 2) + 0.3;
        if (t > 126.0) break;
        if (tracing(t)) continue;
        if (on(t)) this.note(this.mkBass, at(t), M(roots5[Math.min(7, Math.floor((t - 104) / 2.4))] + (i % 4 === 3 ? 12 : 0)), 0.22, 0.2, 320);
      }
      // Fourteen points replace the pulse; their vertical position is pitch.
      [53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81, 84].forEach((note, i) => {
        const t = 114.8 + 0.19 * i;
        if (on(t)) this.note(this.mkFm, at(t), M(note), 0.071, 0.52, (i % 2 ? 1 : -1) * (13 - i) / 30, 0.84);
      });
      sweep(122.8, 6.2, 0.14, 260, 4200, 1.1);
      if (on(123.0)) this.note(this.mkSinePad, at(123.0), 6.2, [M(50), M(62), M(69), M(74)].map((f) => f), 0.06, 5.0, 0.1);
      if (on(126.3)) this.note(this.mkSweep, at(126.3), 2.8, 0.12, 2400, 160, 1.4);
    }

    // ---------- silence + heartbeat 129.2–131.2 ----------
    if (on(129.55)) this.note(this.mkHeartbeat, at(129.55), 0.5);
    if (on(130.15)) this.note(this.mkHeartbeat, at(130.15), 0.42);
    if (on(130.72)) this.note(this.mkHeartbeat, at(130.72), 0.34);

    // ---------- FINALE 131.2–147 ----------
    if (off < 154.6) {
      const f0 = T.detonate, beat = 0.5, bar = 2.0;
      // detonation impact
      if (on(f0)) {
        this.note(this.mkTaiko, at(f0), 0.41);
        this.note(this.mkSub, at(f0), 1.3, M(38), 0.25, 0.055, 1.9);
        this.note(this.mkSweep, at(f0), 2.6, 0.14, 3800, 240, 0.7);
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
        if (b > 0 && on(bt)) this.note(this.mkTaiko, at(bt), 0.27);
        for (let q = 0; q < 4; q++) {
          const t = bt + q * beat;
          if (t >= 133.2 && on(t)) this.note(this.mkKick, at(t), q === 0 ? 0.45 : 0.36);
          if (t >= 135.0 && (q === 1 || q === 3) && on(t)) this.note(this.mkClap, at(t), 0.18, q === 1 ? -0.15 : 0.15);
        }
        for (let h = 0; h < 8; h++) {
          const t = bt + h * (beat / 2);
          if (t >= 135.0 && on(t)) this.note(this.mkHat, at(t), h % 2 ? 0.032 : 0.048, h === 7, h % 2 ? 0.25 : -0.2);
        }
      }
      // grand cadence hits
      for (const t of [143.2, 143.7, 144.2, 144.7, 145.2]) {
        if (on(t)) this.note(this.mkTaiko, at(t), 0.18);
      }
      if (on(143.2)) this.note(this.mkSweep, at(143.2), 2.4, 0.12, 2600, 400, 0.8);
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
        this.note(this.mkBell, at(t), M(n), 0.05, 1.8, -0.1);
      }
      // A wider interval between glints as the skyline arrives.
      const hi = [86, 90, 93, 98, 93, 90];
      for (let i = 0; i < 16; i++) {
        bell(137.4 + i * 0.5, hi[i % hi.length], 0.027, 1.4, i % 2 ? 0.5 : -0.5);
      }
      pad(145.4, 4.62, [50, 57, 62, 66, 69, 74], 0.125, { cutoff: 1350, attack: 1.4, release: 0.81, detune: 9 });

      // Each pier answers at its own pan. Actual shell attacks are
      // triggered by the director; avoid a second kick on every single fire.
      for (const [t, note, pan] of [[146.95, 74, -0.68], [147.12, 78, 0], [147.31, 81, 0.68],
        [148.3, 86, -0.46], [148.52, 90, 0.46], [149.2, 93, 0]]) {
        bell(t, note, 0.072, 1.65, pan);
      }
      for (let i = 0; i < 7; i++) {
        pluck(149.72 + 0.094 * i, [86, 81, 78, 74, 69, 66, 62][i], 0.052, 0.43, (i - 3) * 0.22, 1);
      }
      // Leave air ahead of the launch, then let the last chord and reflected
      // pressure roll into free mode. No snare on the dying embers.
      sweep(151.05, 1.03, 0.086, 340, 2320, 2.6);
      pad(152.25, 1.54, [50, 57, 62, 66, 69, 74], 0.193, { cutoff: 2300, attack: 0.17, release: 2.4, detune: 7 });
      sub(152.25, 1.22, 38, 0.23, 0.1, 1.7);
      bell(152.25, 86, 0.094, 3.8, 0);
      bell(152.48, 90, 0.075, 2.76, -0.69);
      bell(152.62, 93, 0.071, 2.76, 0.69);
      bell(153.05, 74, 0.058, 3.88, 0);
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
    const bells = [86, 90, 83, 85];
    for (let b = 0; b < 4; b++) {
      const bt = t0 + b * 2.0;
      this.mkPad(bt, 2.0, chords[b].map(M), 0.063, { cutoff: 840, attack: 0.9, release: 1.8, detune: 5, wave: 'triangle' });
      this.mkSub(bt, 1.7, M(roots[b]), 0.074, 0.4, 0.9);
      for (let i = 0; i < 4; i++) {
        const t = bt + i * 0.5;
        this.mkPluck(t, M(chords[b][(i * 2) % chords[b].length] + 12), 0.026, 0.5, i % 2 ? 0.4 : -0.4, 1.0);
      }
      this.mkBell(bt + 0.25, M(bells[b]), 0.028, 2.6, b % 2 ? 0.43 : -0.43);
    }
  }
}
