import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DuoSession, sanitizeRemoteDef, type DuoPhase } from '../src/social/duo';
import type { RoomMessage } from '../src/social/realtime';

// A private, in-memory pair of tabs. Even failed broker retries stay in this test.
class Channel {
  static channels = new Set<Channel>();
  static log: RoomMessage[] = [];
  static latency = 0;
  static drop: (msg: RoomMessage) => boolean = () => false;
  onmessage?: (event: { data: string }) => void;
  constructor(readonly name: string) { Channel.channels.add(this); }
  close() { Channel.channels.delete(this); }
  postMessage(data: string) {
    const msg: RoomMessage = JSON.parse(data);
    Channel.log.push(msg);
    if (Channel.drop(msg)) return;
    for (const target of Channel.channels) {
      if (target === this || target.name !== this.name) continue;
      const deliver = () => target.onmessage?.({ data });
      if (Channel.latency) window.setTimeout(deliver, Channel.latency);
      else deliver();
    }
  }
}

const tabs: DuoSession[] = [];
const shell = sanitizeRemoteDef({ kind: 'heart', colors: ['#FFE2B8'] })!;
function tab(phase: DuoPhase = 'free', room = 'abc12345') {
  const cb = {
    onReplay: vi.fn(), onFirework: vi.fn(), onPeerFire: vi.fn(),
    onFusion: vi.fn(), onCharge: vi.fn(), onNotice: vi.fn(),
  };
  const duo = new DuoSession(cb);
  tabs.push(duo);
  duo.setPhase(phase);
  duo.connect(room, 'SecretName');
  return { duo, ...cb };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('BroadcastChannel', Channel);
  vi.stubGlobal('WebSocket', class { constructor() { throw new Error('Local only'); } });
  Channel.log = [];
  Channel.latency = 0;
  Channel.drop = () => false;
});

afterEach(() => {
  for (const tab of tabs.splice(0)) tab.disconnect();
  vi.clearAllTimers();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('duo presence and gestures', () => {
  it('only exchanges gestures in free play and never sends personal details', () => {
    const a = tab();
    const b = tab('watching');
    b.duo.updateName('SecretRecipient');
    expect(a.duo.peerPhase).toBe('watching');
    expect(b.duo.peerPhase).toBe('free');
    a.duo.sendFire(shell, 0, 4, 1);
    a.duo.localChargeUpdate(1, true);
    b.duo.setPhase('finale');
    a.duo.sendFire(shell, 0, 4, 1);
    expect(b.onPeerFire).not.toHaveBeenCalled();
    expect(Channel.log.some(m => m.type === 'fire' || m.type === 'charge')).toBe(false);
    expect(a.duo.canReplay).toBe(true);
    b.duo.setPhase('free');
    const custom = { ...shell, colors: ['SecretBlessing', '#FFE2B8'], name: 'SecretName', photos: ['SecretPhoto'] };
    a.duo.sendFire(custom, 0, 4, 0);
    expect(b.onFirework).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ colors: ['#FFE2B8'] }), 0, 4, 0);
    expect(b.onPeerFire).toHaveBeenCalledOnce();
    expect(b.duo.room?.name).toBe('');
    expect(JSON.stringify(Channel.log)).not.toMatch(/Secret|"(name|blessing|photos)":/);
    b.duo.setPhase('idle');
    expect(a.duo.canReplay).toBe(false);
    expect(a.duo.peerPhase).toBe('idle');
  });

  it('pins one partner, drops stale gestures, clears a departed peer and accepts a new one', () => {
    const a = tab();
    const b = tab();
    const other = tab();
    vi.advanceTimersByTime(4500);
    expect(other.duo.peerOnline).toBe(false);
    expect(a.duo.room?.peerId).toBe(b.duo.room?.selfId);
    b.duo.room?.send('fusion');
    expect(a.onFusion).not.toHaveBeenCalled();
    a.duo.localChargeUpdate(1, true);
    b.duo.localChargeUpdate(1, true);
    vi.advanceTimersByTime(550);
    expect(a.onFusion).toHaveBeenCalledOnce();
    expect(b.onFusion).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(200);
    expect(a.onCharge).toHaveBeenLastCalledWith(1, 0, false);
    b.duo.disconnect();
    expect(a.duo.peerOnline).toBe(false);
    expect(a.onCharge).toHaveBeenLastCalledWith(0, 0, false);
    vi.advanceTimersByTime(2250);
    expect(a.duo.room?.peerId).toBe(other.duo.room?.selfId);
    other.duo.localChargeUpdate(1, true);
    expect(a.onFusion).toHaveBeenCalledOnce();
    other.duo.connect('other123');
    expect(a.duo.peerOnline).toBe(false);
    expect(other.duo.peerOnline).toBe(false);
  });

  it('sends the last charge step before fusion even if both release immediately', () => {
    const a = tab();
    const b = tab();
    a.duo.localChargeUpdate(0.96, true);
    b.duo.localChargeUpdate(0.96, true);
    vi.advanceTimersByTime(16);
    a.duo.localChargeUpdate(0.98, true);
    b.duo.localChargeUpdate(0.98, true);
    a.duo.localChargeUpdate(0, false);
    b.duo.localChargeUpdate(0, false);
    expect(a.onFusion).toHaveBeenCalledOnce();
    expect(b.onFusion).toHaveBeenCalledOnce();
  });

  it('expires a silent peer, stops sending gestures, and rediscovers it without replaying old ones', () => {
    const a = tab();
    const b = tab();
    a.duo.requestReplay();
    Channel.drop = () => true;
    vi.advanceTimersByTime(8100);
    expect(a.duo.peerOnline).toBe(false);
    expect(b.duo.peerPhase).toBe('idle');
    expect(a.duo.replayState).toBe('idle');
    a.duo.sendFire(shell, 0, 4, 1);
    Channel.drop = () => false;
    vi.advanceTimersByTime(2400);
    expect(a.duo.peerOnline).toBe(true);
    expect(b.duo.peerOnline).toBe(true);
    expect(b.duo.replayState).toBe('idle');
    expect(b.onFirework).not.toHaveBeenCalled();
  });
});

describe('mutual finale replay', () => {
  it('needs two separate clicks, ignores unsolicited start packets, and plays local finales once', () => {
    const a = tab('free');
    const b = tab('watching');
    expect(a.duo.requestReplay()).toBe(false);
    b.duo.setPhase('finale');
    expect(a.duo.requestReplay()).toBe(true);
    expect(a.duo.replayState).toBe('waiting');
    expect(b.duo.replayState).toBe('invited');
    const token = Channel.log.find(m => m.action === 'offer')!.token;
    a.duo.room!.send('replay', { action: 'start', token });
    vi.advanceTimersByTime(4000);
    expect(b.onReplay).not.toHaveBeenCalled();
    expect(b.onNotice).not.toHaveBeenCalled();
    expect(b.duo.requestReplay()).toBe(true);
    expect(a.duo.replayState).toBe('countdown');
    expect(b.duo.replayRemaining).toBe(3);
    expect(b.duo.requestReplay()).toBe(false);
    vi.advanceTimersByTime(2999);
    expect(a.onReplay).not.toHaveBeenCalled();
    expect(b.duo.replayRemaining).toBe(1);
    vi.advanceTimersByTime(1);
    a.duo.room!.send('replay', { action: 'start', token });
    vi.advanceTimersByTime(5000);
    expect(a.onReplay).toHaveBeenCalledOnce();
    expect(b.onReplay).toHaveBeenCalledOnce();
    expect(a.duo.replayState).toBe('idle');
    expect(b.duo.replayRemaining).toBe(0);
  });

  it('synchronizes simultaneous clicks despite latency without sharing wall clocks', () => {
    const a = tab();
    const b = tab('finale');
    Channel.latency = 120;
    a.duo.requestReplay();
    b.duo.requestReplay();
    vi.advanceTimersByTime(3239);
    expect(a.onReplay).not.toHaveBeenCalled();
    expect(b.onReplay).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(a.onReplay).toHaveBeenCalledOnce();
    expect(b.onReplay).toHaveBeenCalledOnce();
  });

  it('allows quiet decline, suppresses repeated offers and expires unanswered invitations', () => {
    const a = tab();
    const b = tab();
    a.duo.requestReplay();
    b.duo.cancelReplay();
    expect(a.duo.replayState).toBe('idle');
    a.duo.requestReplay();
    expect(b.duo.replayState).toBe('idle');
    vi.advanceTimersByTime(15100);
    expect(a.duo.requestReplay()).toBe(true);
    expect(b.duo.replayState).toBe('invited');
    vi.advanceTimersByTime(15100);
    expect(a.duo.replayState).toBe('idle');
    expect(b.duo.replayState).toBe('idle');
    expect(a.onReplay).not.toHaveBeenCalled();
    expect(b.onReplay).not.toHaveBeenCalled();
  });

  it('stays quiet when the sender keeps withdrawing and reissuing an offer', () => {
    const a = tab();
    const b = tab();
    a.duo.requestReplay();
    a.duo.cancelReplay();
    a.duo.requestReplay();
    expect(b.duo.replayState).toBe('idle');
    expect(a.duo.replayState).toBe('idle');
    expect(b.duo.requestReplay()).toBe(true);
    expect(a.duo.replayState).toBe('invited');
  });

  it.each(['cancel', 'background', 'leave', 'lost-start', 'offline'])('aborts a replay after %s', reason => {
    const a = tab();
    const b = tab();
    if (reason === 'lost-start') Channel.drop = msg => msg.action === 'start';
    a.duo.requestReplay();
    b.duo.requestReplay();
    vi.advanceTimersByTime(900);
    if (reason === 'cancel') a.duo.cancelReplay();
    if (reason === 'background') b.duo.setPhase('idle');
    if (reason === 'leave') b.duo.disconnect();
    if (reason === 'offline') Channel.drop = () => true;
    vi.advanceTimersByTime(4000);
    expect(a.onReplay).not.toHaveBeenCalled();
    expect(b.onReplay).not.toHaveBeenCalled();
    expect(a.duo.replayState).toBe('idle');
    expect(b.duo.replayState).toBe('idle');
  });
});
