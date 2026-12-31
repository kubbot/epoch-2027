import type { ShellDef, ShellKind } from '../show/fireworks';
import { randomId, RoomClient, type DuoPhase, type RoomMessage } from './realtime';

export type { DuoPhase } from './realtime';
export type ReplayState = 'idle' | 'waiting' | 'invited' | 'countdown';

export interface DuoCallbacks {
  onFirework: (def: ShellDef, x: number, y: number, delay: number) => void;
  onFusion: () => void;
  onReplay?: () => void;
  onPeerFire?: (def: ShellDef) => void;
  onStatus?: (online: boolean, status: string) => void;
  onCharge?: (local: number, peer: number, bothFull: boolean) => void;
  onNotice?: (text: string) => void;
}

const KINDS: ShellKind[] = ['peony', 'chrysanthemum', 'willow', 'ring', 'palm', 'crossette', 'heart', 'star', 'spiral', 'saturn', 'doubleHelix', 'butterfly'];

export function sanitizeRemoteDef(raw: unknown): ShellDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!KINDS.includes(r.kind as ShellKind)) return null;
  const colors = Array.isArray(r.colors)
    ? r.colors.filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 3)
    : [];
  const num = (v: unknown, a: number, b: number, d: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
    return Math.min(b, Math.max(a, n));
  };
  return {
    kind: r.kind as ShellKind,
    colors: colors.length ? colors : ['#FFE2B8'],
    count: Math.round(num(r.count, 30, 700, 360)),
    scale: num(r.scale, 0.3, 1.6, 0.95),
    life: num(r.life, 0.8, 5.0, 2.5),
    drag: num(r.drag, 0.7, 2.5, 1.5),
    gravity: num(r.gravity, 0.1, 1.6, 1.0),
    turbulence: num(r.turbulence, 0, 1.5, 0.34),
    stretch: num(r.stretch, 0, 0.25, 0.14),
    glitter: num(r.glitter, 0, 0.4, 0.15),
    ringTilt: num(r.ringTilt, -1.4, 1.4, 0.28),
    ringRoll: num(r.ringRoll, -3.14, 3.14, 0.08),
    sfx: 'boom',
    soundSize: num(r.soundSize, 0.5, 1.8, 1.0),
    seed: r.seed === undefined ? undefined : Math.round(num(r.seed, 0, 9e9, 1)),
  };
}

export function compactDef(def: ShellDef): Record<string, unknown> {
  return {
    kind: def.kind, colors: def.colors, count: def.count, scale: def.scale, life: def.life,
    drag: def.drag, gravity: def.gravity, turbulence: def.turbulence, stretch: def.stretch,
    glitter: def.glitter, ringTilt: def.ringTilt, ringRoll: def.ringRoll, soundSize: def.soundSize, seed: def.seed,
  };
}

const CHARGE_TTL = 700;
const FULL = 0.98;
const INVITE_TTL = 15000;
const COUNTDOWN = 3000;
const canJoin = (phase: DuoPhase) => phase === 'finale' || phase === 'free';
const clamp = (value: unknown, min: number, max: number, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export class DuoSession {
  room: RoomClient | null = null;
  roomId = '';
  private phase: DuoPhase = 'idle';
  private localCharge = 0;
  private localHolding = false;
  private peerCharge = 0;
  private peerHolding = false;
  private peerAt = -Infinity;
  private lastChargeSend = -Infinity;
  private lastFusionAt = -Infinity;
  private fusionTimer?: number;
  private chargeTimer?: number;

  private replay: ReplayState = 'idle';
  private token = '';
  private acceptedAt: number | null = null;
  private deadline = 0;
  private lastReady = -Infinity;
  private quietUntil = 0;
  private replayTimer?: number;
  private readyTimer?: number;

  constructor(private cb: DuoCallbacks) {}

  get connected() { return !!this.room; }
  get peerOnline() { return !!this.room?.peerOnline; }
  get peerName() { return ''; }
  get peerPhase(): DuoPhase { return this.peerOnline ? this.room!.peerPhase : 'idle'; }
  get canReplay() { return !!this.cb.onReplay && canJoin(this.phase) && canJoin(this.peerPhase); }
  get replayState() { return this.replay; }
  get replayRemaining() {
    return this.replay === 'countdown' ? Math.max(0, Math.ceil((this.deadline - performance.now()) / 1000)) : 0;
  }
  private get bothFree() { return this.phase === 'free' && this.peerPhase === 'free'; }

  connect(roomId: string, _name = '') {
    if (this.room) this.disconnect();
    if (!/^[A-Za-z0-9_-]{6,24}$/.test(roomId)) return;
    this.roomId = roomId;
    const room = new RoomClient(roomId);
    this.room = room;
    room.setPhase(this.phase);
    room.onPresence = () => {
      if (!this.bothFree) this.clearCharge();
      if (!this.canReplay) this.clearReplay();
      if (!this.peerOnline) this.quietUntil = 0;
      this.cb.onStatus?.(this.peerOnline, room.status);
    };
    room.on('fire', (msg) => {
      if (!this.bothFree) return;
      const def = sanitizeRemoteDef(msg.def);
      if (!def) return;
      this.cb.onFirework(def, clamp(msg.x, -1.55, 1.55), clamp(msg.y, 1.5, 6.1, 3.8), clamp(msg.delay, 0, 2, 0.7));
      this.cb.onPeerFire?.(def);
    });
    room.on('charge', (msg) => {
      if (!this.bothFree) return;
      this.peerHolding = msg.h === true;
      this.peerCharge = this.peerHolding ? clamp(msg.c, 0, 1) : 0;
      this.peerAt = performance.now();
      window.clearTimeout(this.chargeTimer);
      if (this.peerHolding) {
        this.chargeTimer = window.setTimeout(() => {
          this.peerHolding = false;
          this.peerCharge = 0;
          this.evaluate();
        }, CHARGE_TTL);
      }
      this.evaluate();
    });
    room.on('fusion', () => { if (this.bothFull()) this.triggerFusion(false); });
    room.on('replay', msg => this.receiveReplay(msg));
    room.start();
  }

  disconnect() {
    this.cancelReplay();
    this.clearCharge();
    if (this.room) {
      this.room.onPresence = undefined;
      this.room.close();
      this.room = null;
    }
    this.roomId = '';
    this.phase = 'idle';
    this.quietUntil = 0;
    this.cb.onStatus?.(false, 'offline');
  }

  updateName(_name: string) { /* Names stay on this device. */ }

  setPhase(phase: DuoPhase) {
    if (phase === this.phase) return;
    this.phase = phase;
    if (!this.canReplay) this.cancelReplay();
    if (!this.bothFree) this.clearCharge();
    this.room?.setPhase(phase);
  }

  // Each click only consents to one replay with this peer. No playhead,
  // personal message or photo is ever sent to the other device.
  requestReplay(): boolean {
    if (!this.canReplay || (this.replay !== 'idle' && this.replay !== 'invited')) return false;
    if (this.replay === 'invited') {
      this.acceptInvite();
    } else {
      this.beginInvite(randomId(), 'waiting');
      this.room!.send('replay', { action: 'offer', token: this.token });
    }
    return true;
  }

  cancelReplay() {
    if (this.replay === 'idle') return;
    const token = this.token;
    this.clearReplay();
    this.room?.send('replay', { action: 'cancel', token });
  }

  private beginInvite(token: string, state: 'waiting' | 'invited') {
    this.clearReplay();
    this.token = token;
    this.replay = state;
    this.replayTimer = window.setTimeout(() => this.cancelReplay(), INVITE_TTL);
  }

  private acceptInvite() {
    this.replay = 'waiting';
    this.acceptedAt = performance.now();
    this.room!.send('replay', { action: 'accept', token: this.token });
  }

  private receiveReplay({ action, token }: RoomMessage) {
    if (!this.canReplay || typeof token !== 'string' || !/^[a-z0-9]{12}$/.test(token)) return;
    if (action === 'offer') {
      if (this.replay === 'idle') {
        if (performance.now() < this.quietUntil) this.room!.send('replay', { action: 'cancel', token });
        else this.beginInvite(token, 'invited');
      } else if (this.replay === 'waiting' && this.acceptedAt === null && this.room!.selfId > this.room!.peerId!) {
        // Crossed requests already include two clicks. Keep one offer.
        this.beginInvite(token, 'invited');
        this.acceptInvite();
      }
      return;
    }
    if (token !== this.token) return;
    if (action === 'cancel') { this.clearReplay(); return; }
    if (action === 'ready' && this.replay === 'countdown') {
      this.lastReady = performance.now();
      return;
    }
    if (this.replay !== 'waiting') return;
    if (action === 'accept' && this.acceptedAt === null) {
      this.beginCountdown(0);
      this.room!.send('replay', { action: 'start', token });
    } else if (action === 'start' && this.acceptedAt !== null) {
      // Only measure the immediate accept/start round trip. Wall clocks can differ.
      const transit = (performance.now() - this.acceptedAt) / 2;
      if (transit > 750) this.cancelReplay();
      else this.beginCountdown(transit);
    }
  }

  private beginCountdown(transit: number) {
    window.clearTimeout(this.replayTimer);
    this.replay = 'countdown';
    this.deadline = performance.now() + COUNTDOWN - transit;
    // Require fresh, mutual readiness during the countdown. A dropped start,
    // lost cancellation or a backgrounded tab must not trigger a solo replay.
    this.readyTimer = window.setInterval(() => {
      this.room?.send('replay', { action: 'ready', token: this.token });
    }, 400);
    this.replayTimer = window.setTimeout(() => {
      const now = performance.now();
      if (!this.canReplay || now - this.lastReady > 1000 || now - this.deadline > 500) {
        this.cancelReplay();
        return;
      }
      this.clearReplay();
      this.cb.onReplay?.();
    }, COUNTDOWN - transit);
  }

  private clearReplay() {
    if (this.replay === 'idle') return;
    // Also suppress repeated invite/withdraw cycles initiated by the sender.
    if (this.replay === 'invited') this.quietUntil = performance.now() + INVITE_TTL;
    window.clearTimeout(this.replayTimer);
    window.clearInterval(this.readyTimer);
    this.replay = 'idle';
    this.acceptedAt = null;
    this.token = '';
    this.lastReady = -Infinity;
  }

  localChargeUpdate(charge: number, holding: boolean) {
    if (!this.bothFree) return;
    // Deliver the full-charge edge before a possible fusion on this same frame.
    const changed = holding !== this.localHolding || (this.localCharge >= FULL) !== (charge >= FULL);
    this.localHolding = holding;
    this.localCharge = holding ? clamp(charge, 0, 1) : 0;
    const now = performance.now();
    if (changed || (holding && now - this.lastChargeSend >= 55)) {
      this.lastChargeSend = now;
      this.room!.send('charge', { c: Math.floor(this.localCharge * 100) / 100, h: holding });
    }
    this.evaluate();
  }

  private clearCharge() {
    if (this.fusionTimer !== undefined) window.clearTimeout(this.fusionTimer);
    if (this.chargeTimer !== undefined) window.clearTimeout(this.chargeTimer);
    this.fusionTimer = this.chargeTimer = undefined;
    this.peerAt = this.lastChargeSend = this.lastFusionAt = -Infinity;
    this.localCharge = this.peerCharge = 0;
    this.localHolding = this.peerHolding = false;
    this.cb.onCharge?.(0, 0, false);
  }

  private bothFull(): boolean {
    return this.bothFree && this.localHolding && this.peerHolding && this.localCharge >= FULL && this.peerCharge >= FULL && performance.now() - this.peerAt < CHARGE_TTL;
  }

  private evaluate() {
    const both = this.bothFull();
    this.cb.onCharge?.(this.localCharge, this.peerCharge, both);
    if (!both) {
      if (this.fusionTimer !== undefined) window.clearTimeout(this.fusionTimer);
      this.fusionTimer = undefined;
      return;
    }
    if (performance.now() - this.lastFusionAt < 6500) return;
    if (this.room!.selfId < this.room!.peerId!) {
      this.triggerFusion(true);
    } else if (this.fusionTimer === undefined) {
      this.fusionTimer = window.setTimeout(() => {
        this.fusionTimer = undefined;
        if (this.bothFull()) this.triggerFusion(false);
      }, 520);
    }
  }

  private triggerFusion(send: boolean) {
    const now = performance.now();
    if (now - this.lastFusionAt < 6500) return;
    this.lastFusionAt = now;
    window.clearTimeout(this.fusionTimer);
    this.fusionTimer = undefined;
    if (send) this.room!.send('fusion');
    this.cb.onFusion();
  }

  sendFire(def: ShellDef, x: number, y: number, delay: number) {
    if (!this.bothFree) return;
    const safe = sanitizeRemoteDef(def);
    if (safe) this.room!.send('fire', {
      def: compactDef(safe), x: clamp(x, -1.55, 1.55), y: clamp(y, 1.5, 6.1, 3.8), delay: clamp(delay, 0, 2, 0.7),
    });
  }
}
