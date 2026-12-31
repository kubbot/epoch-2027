export type RoomStatus = 'connecting' | 'online' | 'offline';

export interface RoomMessage {
  id: string;
  from: string;
  type: string;
  t?: number;
  [k: string]: unknown;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const wire = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

function utf8(s: string): Uint8Array { return enc.encode(s); }

export function encodeRemainingLength(len: number): number[] {
  const out: number[] = [];
  do {
    let b = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) b |= 0x80;
    out.push(b);
  } while (len > 0);
  return out;
}

function u16(n: number): number[] { return [(n >> 8) & 0xff, n & 0xff]; }

export function buildConnectPacket(clientId: string, keepAlive = 30): Uint8Array {
  const id = utf8(clientId);
  const body: number[] = [0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, ...u16(keepAlive), ...u16(id.length), ...Array.from(id)];
  return new Uint8Array([0x10, ...encodeRemainingLength(body.length), ...body]);
}

export function buildSubscribePacket(topic: string, packetId = 1): Uint8Array {
  const t = utf8(topic);
  const body = [...u16(packetId), ...u16(t.length), ...Array.from(t), 0x00];
  return new Uint8Array([0x82, ...encodeRemainingLength(body.length), ...body]);
}

export function buildPublishPacket(topic: string, payload: string): Uint8Array {
  const t = utf8(topic);
  const p = utf8(payload);
  const body = [...u16(t.length), ...Array.from(t), ...Array.from(p)];
  return new Uint8Array([0x30, ...encodeRemainingLength(body.length), ...body]);
}

export interface MqttPacket { type: number; flags: number; body: Uint8Array; }

export function tryParsePackets(buf: Uint8Array): { packets: MqttPacket[]; rest: Uint8Array } {
  const packets: MqttPacket[] = [];
  let offset = 0;
  while (offset < buf.length) {
    if (buf.length - offset < 2) break;
    const first = buf[offset];
    let mult = 1;
    let rem = 0;
    let pos = offset + 1;
    let ok = false;
    for (let i = 0; i < 4; i++) {
      if (pos >= buf.length) break;
      const b = buf[pos++];
      rem += (b & 0x7f) * mult;
      if ((b & 0x80) === 0) { ok = true; break; }
      mult *= 128;
    }
    if (!ok) break;
    if (buf.length - pos < rem) break;
    packets.push({ type: first >> 4, flags: first & 0x0f, body: buf.slice(pos, pos + rem) });
    offset = pos + rem;
  }
  return { packets, rest: buf.slice(offset) };
}

export function extractPublish(body: Uint8Array): { topic: string; payload: string } | null {
  if (body.length < 2) return null;
  const tlen = (body[0] << 8) | body[1];
  if (2 + tlen > body.length) return null;
  return { topic: dec.decode(body.slice(2, 2 + tlen)), payload: dec.decode(body.slice(2 + tlen)) };
}

const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

export function randomId(len = 12): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

const PHASES = ['idle', 'watching', 'finale', 'free'] as const;
export type DuoPhase = typeof PHASES[number];
const HEARTBEAT = 2200;
const PEER_TTL = 7600;
const PING_INTERVAL = HEARTBEAT * 3;

export class RoomClient {
  readonly selfId = randomId(10);
  // Compatibility with old consumers. Display names never leave the device.
  readonly name = '';
  readonly peerName = '';
  peerId: string | null = null;
  peerPhase: DuoPhase = 'idle';
  status: RoomStatus = 'offline';
  onPresence?: () => void;

  private phase: DuoPhase = 'idle';
  private running = false;
  private bc: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private brokerIdx = 0;
  private waitingSince = 0;
  private lastPing = 0;
  private awaitingPong = false;
  private lastLocalPresence = -Infinity;
  private lastPresence = -Infinity;
  private sequence = 0;
  private latest = new Map<string, number>();
  private handlers = new Map<string, ((msg: RoomMessage) => void)[]>();
  private tickTimer?: number;
  private peerTimer?: number;
  private connectTimer?: number;
  private reconnectTimer?: number;

  constructor(readonly roomId: string, _name = '') {}

  get peerOnline() { return this.peerId !== null && performance.now() - this.lastPresence < PEER_TTL; }
  private get topic() { return 'ember2027/v1/room/' + this.roomId; }

  start() {
    if (this.running || !/^[A-Za-z0-9_-]{6,24}$/.test(this.roomId)) return;
    this.running = true;
    try {
      const channel = new BroadcastChannel('ember2027-room-' + this.roomId);
      this.bc = channel;
      channel.onmessage = (ev) => {
        if (channel === this.bc && typeof ev.data === 'string') this.onRaw(ev.data, true);
      };
    } catch { this.bc = null; }
    this.connectMqtt();
    this.tickTimer = window.setInterval(() => this.tick(), HEARTBEAT);
    this.announce('hello');
  }

  close() {
    if (!this.running) return;
    if (this.peerId) this.write('bye', {}, this.peerId);
    this.running = false;
    window.clearInterval(this.tickTimer);
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    this.brokerIdx = 0;
    try { this.bc?.close(); } catch { /* already closed */ }
    this.bc = null;
    this.closeWs();
    this.status = 'offline';
    this.forgetPeer();
    this.latest.clear();
  }

  updateName(_name: string) { /* Local only. */ }

  setPhase(phase: DuoPhase) {
    if (phase === this.phase || !PHASES.includes(phase)) return;
    this.phase = phase;
    this.announce('ping');
  }

  on(type: string, fn: (msg: RoomMessage) => void) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type)!.push(fn);
  }

  send(type: 'charge' | 'fusion' | 'fire' | 'replay', payload: Record<string, unknown> = {}) {
    if (this.peerOnline && this.peerId) this.write(type, payload, this.peerId);
  }

  private write(type: string, payload: Record<string, unknown>, to: string | null) {
    if (!this.running) return;
    const raw = JSON.stringify({ ...payload, id: randomId(10), from: this.selfId, type, seq: ++this.sequence, to });
    try { this.bc?.postMessage(raw); } catch { /* MQTT may still be available */ }
    if (this.status === 'online') this.transmit(buildPublishPacket(this.topic, raw));
  }

  private announce(type: 'hello' | 'hi' | 'ping', to = this.peerId) {
    this.write(type, { phase: this.phase }, to);
  }

  private forgetPeer() {
    window.clearTimeout(this.peerTimer);
    if (this.peerId) this.waitingSince = performance.now();
    this.peerId = null;
    this.peerPhase = 'idle';
    this.lastLocalPresence = this.lastPresence = -Infinity;
    this.onPresence?.();
  }

  private onRaw(raw: string, local: boolean) {
    if (!this.running || raw.length > 4096) return;
    let msg: RoomMessage;
    try { msg = JSON.parse(raw) as RoomMessage; } catch { return; }
    if (!msg || typeof msg.id !== 'string' || typeof msg.type !== 'string' || typeof msg.from !== 'string' || !/^[a-z0-9]{10}$/.test(msg.from)
      || msg.from === this.selfId || (msg.to !== null && msg.to !== this.selfId)
      || typeof msg.seq !== 'number' || !Number.isSafeInteger(msg.seq) || msg.seq < 1) return;
    if (this.peerId && !this.peerOnline) this.forgetPeer();
    if (this.peerId && this.peerId !== msg.from) return;

    const presence = msg.type === 'hello' || msg.type === 'hi' || msg.type === 'ping';
    if (presence && !PHASES.includes(msg.phase as DuoPhase)) return;
    if (local && presence && this.peerId === msg.from) this.lastLocalPresence = performance.now();
    // The same packet may arrive twice, or out of order, over the two transports.
    if (msg.seq <= (this.latest.get(msg.from) ?? 0)) return;
    if (this.latest.size >= 16 && !this.latest.has(msg.from)) this.latest.clear();
    this.latest.set(msg.from, msg.seq);
    if (presence) {
      // A broadcast is only discovery. Wait for an answer addressed to this tab
      // before showing a partner or letting a third tab affect the pair.
      if (!msg.to) {
        this.announce('hi', msg.from);
        return;
      }
      const joined = !this.peerId;
      const changed = joined || this.peerPhase !== msg.phase;
      this.peerId = msg.from;
      this.peerPhase = msg.phase as DuoPhase;
      this.lastPresence = performance.now();
      if (local) this.lastLocalPresence = this.lastPresence;
      window.clearTimeout(this.peerTimer);
      this.peerTimer = window.setTimeout(() => this.forgetPeer(), PEER_TTL);
      if (changed) this.onPresence?.();
      if (joined || msg.type === 'hello') this.announce('ping');
      return;
    }
    if (msg.from !== this.peerId || msg.to !== this.selfId) return;
    if (msg.type === 'bye') { this.forgetPeer(); return; }
    for (const handler of this.handlers.get(msg.type) ?? []) handler(msg);
  }

  private tick() {
    if (this.peerId && !this.peerOnline) this.forgetPeer();
    this.announce('ping');
    if (this.status !== 'online') return;
    const now = performance.now();
    // Return a lone fallback subscriber to the common meeting point.
    if (this.brokerIdx !== 0 && !this.peerId && now - this.waitingSince > 20000) {
      this.brokerIdx = 0;
      this.reconnect();
    } else if (now - this.lastPing >= PING_INTERVAL) {
      if (this.awaitingPong) { this.reconnect(); return; }
      this.lastPing = now;
      this.awaitingPong = true;
      this.transmit(new Uint8Array([0xc0, 0]));
    }
  }

  private transmit(packet: Uint8Array) {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) { this.reconnect(); return; }
    try { ws.send(wire(packet)); } catch { this.reconnect(); }
  }

  private connectMqtt() {
    if (!this.running) return;
    this.status = 'connecting';
    this.onPresence?.();
    let ws: WebSocket;
    try { ws = new WebSocket(BROKERS[this.brokerIdx], 'mqtt'); }
    catch { this.reconnect(); return; }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    let buffer: Uint8Array = new Uint8Array(0);
    let subscribing = false;
    const fail = () => { if (this.ws === ws) this.reconnect(); };
    this.connectTimer = window.setTimeout(fail, 6500);
    ws.onclose = ws.onerror = fail;
    ws.onopen = () => {
      if (this.ws === ws) this.transmit(buildConnectPacket('ember_' + this.selfId));
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws || !(ev.data instanceof ArrayBuffer)) return;
      const chunk = new Uint8Array(ev.data);
      if (buffer.length + chunk.length > 65536) { fail(); return; }
      const merged = new Uint8Array(buffer.length + chunk.length);
      merged.set(buffer); merged.set(chunk, buffer.length);
      const { packets, rest } = tryParsePackets(merged);
      buffer = rest;
      for (const { type, flags, body } of packets) {
        if (this.ws !== ws) return;
        if (type === 2) {
          if (this.status !== 'connecting' || subscribing || flags || body.length !== 2 || body[0] || body[1]) { fail(); return; }
          subscribing = true;
          this.transmit(buildSubscribePacket(this.topic));
        } else if (type === 9) {
          // SUBACK must grant our sole QoS 0 subscription, packet identifier 1.
          if (!subscribing || flags || body.length !== 3 || body[0] || body[1] !== 1 || body[2]) { fail(); return; }
          subscribing = false;
          window.clearTimeout(this.connectTimer);
          this.status = 'online';
          this.lastPing = this.waitingSince = performance.now();
          this.awaitingPong = false;
          this.announce('hello');
          this.onPresence?.();
        } else if (type === 13 && !flags && !body.length) {
          this.awaitingPong = false;
        } else if (type === 3 && !flags && this.status === 'online') {
          // Ignore retained messages. Last week's fireworks must not play today.
          const pub = extractPublish(body);
          if (pub?.topic === this.topic) this.onRaw(pub.payload, false);
        }
      }
    };
  }

  private closeWs() {
    window.clearTimeout(this.connectTimer);
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(); } catch { /* already closed */ }
  }

  private reconnect() {
    if (!this.running || this.reconnectTimer !== undefined) return;
    // Retry the last successful broker first. Rotating on every disconnect
    // strands one participant on a different service after a network change.
    if (this.status === 'connecting') this.brokerIdx = (this.brokerIdx + 1) % BROKERS.length;
    this.closeWs();
    this.status = 'offline';
    if (performance.now() - this.lastLocalPresence >= PEER_TTL) this.forgetPeer();
    else this.onPresence?.();
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connectMqtt();
    }, 1500 + Math.random() * 1500);
  }
}
