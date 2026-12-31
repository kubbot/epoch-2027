import type { ShellDef, ShellKind } from '../show/fireworks';
import { RoomClient } from './realtime';

export interface DuoCallbacks {
  onFirework: (def: ShellDef, x: number, y: number, delay: number) => void;
  onFusion: () => void;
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

export class DuoSession {
  room: RoomClient | null = null;
  roomId = '';
  private localCharge = 0;
  private localHolding = false;
  private peerCharge = 0;
  private peerHolding = false;
  private peerAt = 0;
  private lastChargeSend = 0;
  private lastFusionAt = -10000;
  private fusionTimer: number | null = null;

  constructor(private cb: DuoCallbacks) {}

  get connected() { return !!this.room; }
  get peerOnline() { return !!this.room?.peerOnline; }
  get peerName() { return this.room?.peerName || ''; }

  connect(roomId: string, name = '') {
    this.disconnect();
    this.roomId = roomId;
    const room = new RoomClient(roomId, name);
    this.room = room;
    room.on('fire', (msg) => {
      const def = sanitizeRemoteDef(msg.def);
      const x = Math.min(1.55, Math.max(-1.55, Number(msg.x) || 0));
      const y = Math.min(6.1, Math.max(1.5, Number(msg.y) || 3.8));
      const delay = Math.min(2.0, Math.max(0, Number(msg.delay) || 0.7));
      if (def) { this.cb.onFirework(def, x, y, delay); this.cb.onPeerFire?.(def); }
    });
    room.on('charge', (msg) => {
      this.peerCharge = Math.min(1, Math.max(0, Number(msg.c) || 0));
      this.peerHolding = !!msg.h;
      this.peerAt = performance.now();
      this.evaluate();
    });
    room.on('fusion', () => {
      this.onRemoteFusion();
    });
    room.start();
  }

  disconnect() {
    if (this.fusionTimer) { window.clearTimeout(this.fusionTimer); this.fusionTimer = null; }
    if (this.room) { this.room.close(); this.room = null; }
    this.roomId = '';
    this.peerCharge = 0; this.peerHolding = false;
    this.cb.onStatus?.(false, 'offline');
  }

  updateName(name: string) { this.room?.updateName(name); }

  localChargeUpdate(charge: number, holding: boolean) {
    this.localCharge = charge;
    this.localHolding = holding;
    const now = performance.now();
    if (this.room && (now - this.lastChargeSend > 55 || holding !== this.lastHoldingSent)) {
      this.lastChargeSend = now;
      this.lastHoldingSent = holding;
      this.room.send('charge', { c: Math.round(charge * 100) / 100, h: holding });
    }
    this.evaluate();
  }
  private lastHoldingSent = false;

  private bothFull(): boolean {
    return this.localHolding && this.peerHolding && this.localCharge >= 0.98 && this.peerCharge >= 0.98 && performance.now() - this.peerAt < 700;
  }

  private evaluate() {
    const both = this.bothFull();
    this.cb.onCharge?.(this.localCharge, this.peerCharge, both);
    if (!both) { return; }
    const now = performance.now();
    if (now - this.lastFusionAt < 6500) return;
    const peerId = this.room?.peerId || '';
    const selfId = this.room?.selfId || '';
    if (peerId && selfId < peerId) {
      // initiator
      this.triggerFusion(true);
    } else if (!this.fusionTimer) {
      // responder fallback if the fusion message was lost
      this.fusionTimer = window.setTimeout(() => {
        this.fusionTimer = null;
        if (this.bothFull() && performance.now() - this.lastFusionAt > 6500) this.triggerFusion(false);
      }, 520);
    }
  }

  private triggerFusion(send: boolean) {
    const now = performance.now();
    if (now - this.lastFusionAt < 6500) return;
    this.lastFusionAt = now;
    if (send) this.room?.send('fusion', {});
    this.cb.onFusion();
  }

  private onRemoteFusion() {
    const now = performance.now();
    if (now - this.lastFusionAt < 6500) return;
    this.lastFusionAt = now;
    if (this.fusionTimer) { window.clearTimeout(this.fusionTimer); this.fusionTimer = null; }
    this.cb.onFusion();
  }

  sendFire(def: ShellDef, x: number, y: number, delay: number) {
    this.room?.send('fire', { def: compactDef(def), x, y, delay });
  }
}
