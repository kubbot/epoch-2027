import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomClient, buildPublishPacket, extractPublish, tryParsePackets } from '../src/social/realtime';

const topic = 'ember2027/v1/room/abc12345';
const connack = [0x20, 2, 0, 0];
const suback = [0x90, 3, 0, 1, 0];

class Socket {
  static OPEN = 1;
  static created: Socket[] = [];
  readyState = 1;
  sent: Uint8Array[] = [];
  onopen?: () => void;
  onmessage?: (event: {data: ArrayBuffer}) => void;
  onclose?: () => void;
  constructor(readonly url: string) { Socket.created.push(this); }
  send(data: ArrayBuffer) { this.sent.push(new Uint8Array(data)); }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.();
  }
  packet(bytes: ArrayLike<number>) { this.onmessage?.({ data: new Uint8Array(bytes).buffer }); }
  join() { this.onopen?.(); this.packet(connack); this.packet(suback); }
  publish(seq: number, phase: string, path = topic, retained = false) {
    const raw = { id: 'message' + seq, type: 'hi', from: 'other12345', to: room.selfId, phase, seq };
    const bytes = buildPublishPacket(path, JSON.stringify(raw));
    if (retained) bytes[0] |= 1;
    this.packet(bytes);
  }
}

let room: RoomClient;
let socket: Socket;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('WebSocket', Socket);
  Socket.created = [];
  room = new RoomClient('abc12345', 'PrivateName');
  room.setPhase('watching');
  room.start();
  socket = Socket.created[0];
});
afterEach(() => {
  room.close();
  expect(vi.getTimerCount()).toBe(0);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('room connection, with an isolated MQTT socket', () => {
  it('only announces a name-free presence after successful subscription', () => {
    socket.onopen?.();
    socket.packet(connack);
    expect(room.status).toBe('connecting');
    expect(socket.sent.map(p => p[0])).toEqual([0x10, 0x82]);
    socket.publish(1, 'free');
    expect(room.peerOnline).toBe(false);
    socket.packet(suback.slice(0, 2));
    expect(room.status).toBe('connecting');
    socket.packet(suback.slice(2));
    expect(room.status).toBe('online');
    const packet = tryParsePackets(socket.sent[2]).packets[0];
    const message = extractPublish(packet.body)!;
    expect(message.topic).toBe(topic);
    expect(JSON.parse(message.payload)).toMatchObject({ type: 'hello', phase: 'watching' });
    expect(JSON.parse(message.payload)).not.toHaveProperty('name');
    expect(message.payload).not.toContain('PrivateName');
    expect(room.peerOnline).toBe(false);
  });

  it.each([
    [0x20, 2, 0, 5],
    [...connack, 0x90, 3, 0, 1, 0x80],
    [...connack, 0x90, 3, 0, 2, 0],
    connack,
  ].map(bytes => ({ bytes })))('retries rejected, mismatched or missing acknowledgments ($bytes)', ({ bytes }) => {
    socket.onopen?.();
    socket.packet(bytes);
    vi.advanceTimersByTime(6500);
    expect(room.status).not.toBe('online');
    expect(socket.readyState).toBe(3);
    vi.advanceTimersByTime(3000);
    expect(Socket.created[1].url).not.toBe(socket.url);
  });

  it('rejects retained and stale presence, clears the old peer on loss and retries the same broker', () => {
    socket.join();
    socket.publish(1, 'free', topic + '-elsewhere');
    socket.publish(2, 'free', topic, true);
    socket.publish(3, 'bogus-phase');
    expect(room.peerOnline).toBe(false);
    socket.publish(5, 'finale');
    socket.publish(4, 'idle');
    expect(room.peerOnline).toBe(true);
    expect(room.peerPhase).toBe('finale');
    socket.close();
    expect(room.status).toBe('offline');
    expect(room.peerId).toBeNull();
    expect(room.peerPhase).toBe('idle');
    expect(room.peerOnline).toBe(false);
    vi.advanceTimersByTime(3100);
    const second = Socket.created[1];
    expect(second.url).toBe(socket.url);
    second.join();
    socket.publish(10, 'free');
    expect(room.peerOnline).toBe(false);
    second.publish(6, 'watching');
    expect(room.peerPhase).toBe('watching');
    expect(room.status).toBe('online');
  });

  it('detects a half-open socket while distinguishing a live broker from an absent peer', () => {
    socket.join();
    socket.publish(1, 'free');
    vi.advanceTimersByTime(6600);
    expect(socket.sent.at(-1)).toEqual(new Uint8Array([0xc0, 0]));
    socket.packet([0xd0, 0]);
    vi.advanceTimersByTime(1500);
    expect(room.status).toBe('online');
    expect(room.peerOnline).toBe(false);
    vi.advanceTimersByTime(11700);
    expect(socket.readyState).toBe(3);
    expect(room.status).toBe('offline');
  });

  it('returns a lone fallback connection to the common broker and cancels pending retries on close', () => {
    socket.close();
    vi.advanceTimersByTime(3000);
    const fallback = Socket.created[1];
    fallback.join();
    for (let i = 0; i < 11; i++) {
      vi.advanceTimersByTime(2200);
      fallback.packet([0xd0, 0]);
    }
    vi.advanceTimersByTime(3000);
    expect(Socket.created[2].url).toBe(socket.url);
    room.close();
    vi.advanceTimersByTime(20000);
    expect(Socket.created).toHaveLength(3);
  });

  it('can restart the room and retry even if it was closed during a pending retry', () => {
    socket.close();
    room.close();
    room.start();
    room.start();
    expect(Socket.created).toHaveLength(2);
    expect(Socket.created[1].url).toBe(socket.url);
    Socket.created[1].close();
    vi.advanceTimersByTime(3000);
    expect(Socket.created).toHaveLength(3);
  });
});
