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

export class RoomClient {
  readonly roomId: string;
  readonly selfId: string;
  peerId: string | null = null;
  peerName = '';
  peerOnline = false;
  status: RoomStatus = 'connecting';
  private bc: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private mqttReady = false;
  private rxBuf: Uint8Array = new Uint8Array(0);
  private seen = new Set<string>();
  private seenQueue: string[] = [];
  private handlers = new Map<string, ((msg: RoomMessage) => void)[]>();
  private lastSeen = 0;
  private pingTimer: number | null = null;
  private brokerIdx = 0;
  private reconnectTimer: number | null = null;
  private name = '';
  private closed = false;
  private connectedOnce = false;

  constructor(roomId: string, name = '') {
    this.roomId = roomId;
    this.selfId = randomId(10);
    this.name = name;
  }

  start() {
    this.closed = false;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.bc = new BroadcastChannel('ember2027-room-' + this.roomId);
        this.bc.onmessage = (ev) => { if (typeof ev.data === 'string') this.onRaw(ev.data); };
      }
    } catch { this.bc = null; }
    this.connectMqtt();
    this.pingTimer = window.setInterval(() => this.tick(), 2200);
    this.hello();
  }

  close() {
    this.closed = true;
    if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    try { this.bc?.close(); } catch { /* ignore */ }
    this.bc = null;
    this.closeWs();
    this.peerOnline = false;
  }

  updateName(name: string) {
    this.name = name;
    this.hello();
  }

  private hello() {
    this.send('hello', { name: this.name });
  }

  private tick() {
    this.send('ping', {});
    const was = this.peerOnline;
    this.peerOnline = Date.now() - this.lastSeen < 7600;
    if (was && !this.peerOnline) this.hello();
    if (this.bc && this.status !== 'online') { /* local channel still works */ }
  }

  on(type: string, fn: (msg: RoomMessage) => void) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type)!.push(fn);
  }

  send(type: string, payload: Record<string, unknown> = {}) {
    if (this.closed) return;
    const msg: RoomMessage = { id: randomId(10), from: this.selfId, type, t: Date.now(), ...payload };
    const raw = JSON.stringify(msg);
    try { this.bc?.postMessage(raw); } catch { /* ignore */ }
    this.mqttPublish(raw);
  }

  private markSeen(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    this.seenQueue.push(id);
    if (this.seenQueue.length > 400) { const old = this.seenQueue.shift(); if (old) this.seen.delete(old); }
    return true;
  }

  private updatePeer(msg: RoomMessage) {
    this.lastSeen = Date.now();
    this.peerId = msg.from;
    if (typeof msg.name === 'string' && msg.name) this.peerName = msg.name.slice(0, 24);
    if (!this.peerOnline) { this.peerOnline = true; }
  }

  private onRaw(raw: string) {
    if (this.closed) return;
    let msg: RoomMessage;
    try { msg = JSON.parse(raw) as RoomMessage; } catch { return; }
    if (!msg || typeof msg.id !== 'string' || typeof msg.from !== 'string' || typeof msg.type !== 'string') return;
    if (msg.from === this.selfId) return;
    if (!this.markSeen(msg.id)) return;
    if (msg.type === 'hello') {
      this.updatePeer(msg);
      this.send('hi', { name: this.name });
      return;
    }
    if (msg.type === 'hi' || msg.type === 'ping') {
      this.updatePeer(msg);
      return;
    }
    if (msg.from === this.peerId) this.lastSeen = Date.now();
    const hs = this.handlers.get(msg.type);
    if (hs) for (const h of hs) { try { h(msg); } catch { /* ignore */ } }
  }

  private connectMqtt() {
    if (this.closed) return;
    const url = BROKERS[this.brokerIdx % BROKERS.length];
    this.status = 'connecting';
    let ws: WebSocket;
    try { ws = new WebSocket(url, 'mqtt'); } catch { this.scheduleReconnect(); return; }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.rxBuf = new Uint8Array(0);
    let connTimer = window.setTimeout(() => { if (this.ws === ws && !this.mqttReady) { try { ws.close(); } catch { /* ignore */ } } }, 6500);
    ws.onopen = () => {
      try {
        this.mqttReady = false;
        ws.send(wire(buildConnectPacket('ember_' + this.selfId)));
      } catch { /* ignore */ }
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      const data = ev.data;
      let chunk: Uint8Array;
      if (data instanceof ArrayBuffer) chunk = new Uint8Array(data);
      else if (typeof data === 'string') chunk = utf8(data);
      else return;
      const merged = new Uint8Array(this.rxBuf.length + chunk.length);
      merged.set(this.rxBuf); merged.set(chunk, this.rxBuf.length);
      const { packets, rest } = tryParsePackets(merged);
      this.rxBuf = rest;
      for (const p of packets) {
        if (p.type === 2) {
          this.mqttReady = true;
          window.clearTimeout(connTimer);
          this.status = 'online';
          try { ws.send(wire(buildSubscribePacket('ember2027/v1/room/' + this.roomId, 1))); } catch { /* ignore */ }
          if (!this.connectedOnce) { this.connectedOnce = true; }
          this.hello();
          this.send('ping', {});
        } else if (p.type === 3) {
          const pub = extractPublish(p.body);
          if (pub) this.onRaw(pub.payload);
        }
      }
    };
    const onDown = () => {
      window.clearTimeout(connTimer);
      if (this.ws !== ws) return;
      this.ws = null;
      this.mqttReady = false;
      if (this.status === 'online') this.status = 'offline';
      this.scheduleReconnect();
    };
    ws.onclose = onDown;
    ws.onerror = () => { try { ws.close(); } catch { /* ignore */ } };
  }

  private closeWs() {
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try { ws.onclose = null; ws.close(); } catch { /* ignore */ }
    }
    this.mqttReady = false;
  }

  private scheduleReconnect() {
    if (this.closed) return;
    if (this.reconnectTimer) return;
    this.brokerIdx++;
    if (this.brokerIdx % BROKERS.length === 0) this.status = 'offline';
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connectMqtt();
    }, 1500 + Math.random() * 1500);
  }

  private mqttPublish(raw: string) {
    if (this.ws && this.mqttReady && this.ws.readyState === WebSocket.OPEN) {
      try { this.ws.send(wire(buildPublishPacket('ember2027/v1/room/' + this.roomId, raw))); } catch { /* ignore */ }
    }
  }
}
