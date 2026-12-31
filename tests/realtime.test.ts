import { describe, it, expect } from 'vitest';
import {
  encodeRemainingLength, buildConnectPacket, buildSubscribePacket, buildPublishPacket,
  tryParsePackets, extractPublish,
} from '../src/social/realtime';
import { sanitizeRemoteDef, compactDef, DuoSession } from '../src/social/duo';
import { ShellDef } from '../src/show/fireworks';

describe('mini MQTT codec', () => {
  it('encodes remaining length varints', () => {
    expect(encodeRemainingLength(0)).toEqual([0]);
    expect(encodeRemainingLength(127)).toEqual([127]);
    expect(encodeRemainingLength(128)).toEqual([0x80, 0x01]);
    expect(encodeRemainingLength(16383)).toEqual([0xff, 0x7f]);
    expect(encodeRemainingLength(16384)).toEqual([0x80, 0x80, 0x01]);
  });

  it('builds a CONNECT packet with protocol header', () => {
    const p = buildConnectPacket('ember_abc');
    expect(p[0]).toBe(0x10);
    const parsed = tryParsePackets(p);
    expect(parsed.packets).toHaveLength(1);
    expect(parsed.packets[0].type).toBe(1);
    expect(Array.from(parsed.rest)).toEqual([]);
    const body = Array.from(parsed.packets[0].body);
    expect(body.slice(0, 8)).toEqual([0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02]);
  });

  it('round-trips PUBLISH packets and survives arbitrary chunking', () => {
    const topic = 'ember2027/v1/room/ABCD2345';
    const payload = JSON.stringify({ id: 'a1', from: 'u1', type: 'fire', def: { kind: 'heart' } });
    const pub = buildPublishPacket(topic, payload);
    // feed byte by byte
    let buf: Uint8Array = new Uint8Array(0);
    const out: string[] = [];
    for (let i = 0; i < pub.length; i++) {
      const merged = new Uint8Array(buf.length + 1);
      merged.set(buf); merged[buf.length] = pub[i];
      const { packets, rest } = tryParsePackets(merged);
      buf = rest;
      for (const p of packets) {
        expect(p.type).toBe(3);
        const ex = extractPublish(p.body);
        expect(ex).not.toBeNull();
        expect(ex!.topic).toBe(topic);
        out.push(ex!.payload);
      }
    }
    expect(out).toEqual([payload]);
    expect(Array.from(buf)).toEqual([]);
  });

  it('parses multiple concatenated packets', () => {
    const a = buildSubscribePacket('t/1', 7);
    const b = buildPublishPacket('t/1', 'hi');
    const both = new Uint8Array(a.length + b.length);
    both.set(a); both.set(b, a.length);
    const { packets, rest } = tryParsePackets(both);
    expect(packets.map((p) => p.type)).toEqual([8, 3]);
    expect(rest.length).toBe(0);
    expect(extractPublish(packets[1].body)!.payload).toBe('hi');
  });
});

describe('duo payload validation', () => {
  const base: ShellDef = { kind: 'spiral', colors: ['#FFE2B8', '#FF9DB0'], count: 420, scale: 1.0, life: 2.6, drag: 1.5, gravity: 1, turbulence: 0.3, stretch: 0.14, glitter: 0.15, sfx: 'bigboom', soundSize: 1.2, seed: 123 };

  it('round-trips compact defs', () => {
    const back = sanitizeRemoteDef(JSON.parse(JSON.stringify(compactDef(base))));
    expect(back).not.toBeNull();
    expect(back!.kind).toBe('spiral');
    expect(back!.colors).toEqual(base.colors);
    expect(back!.count).toBe(420);
    expect(back!.seed).toBe(123);
  });

  it('rejects invalid remote shells', () => {
    expect(sanitizeRemoteDef(null)).toBeNull();
    expect(sanitizeRemoteDef({ kind: 'not-a-shell' })).toBeNull();
    expect(sanitizeRemoteDef({ kind: 'peony', colors: ['red', 5], count: 1e9, scale: 999, life: -5 })).not.toBeNull();
    const v = sanitizeRemoteDef({ kind: 'peony', colors: ['red', 5], count: 1e9, scale: 999, life: -5 })!;
    expect(v.colors).toEqual(['#FFE2B8']);
    expect(v.count).toBe(700);
    expect(v.scale).toBe(1.6);
    expect(v.life).toBe(0.8);
  });

  it('constructs with callbacks and stays inert without a room', () => {
    const duo = new DuoSession({ onFirework: () => undefined, onFusion: () => undefined });
    expect(duo.connected).toBe(false);
    expect(duo.peerOnline).toBe(false);
    duo.sendFire(base, 0, 4, 0.7);
    duo.localChargeUpdate(1, true);
    duo.disconnect();
  });
});
