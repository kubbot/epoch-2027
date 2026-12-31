import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/audio/engine';
import { LEGACY_ACT1_START, T, YEAR_DUR, legacyToGlobal } from '../src/show/timeline';

// Isolate transport from DSP. scripts/audio-render.mjs exercises the actual
// synthesis graph in Chrome with the director's full event stream.
function transport() {
  const engine = new AudioEngine();
  const clock = {
    currentTime: 17.34, state: 'running',
    async suspend() { this.state = 'suspended'; },
    async resume() { this.state = 'running'; },
  };
  const schedule = vi.fn();
  Object.assign(engine, {
    backing: { gain: { cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn() } },
    queueLetter: vi.fn(), ctx: clock, replaceBuses: vi.fn(), scheduleYearScore: vi.fn(), scheduleScore: schedule,
  });
  return { engine, clock, schedule };
}

describe('audio clock', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('batches by context time, never by wall time, and discards pending notes on restart', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    const { clock, engine, schedule } = transport();
    const play = vi.fn();
    schedule.mockImplementation((base: number, offset: number) => {
      for (const delay of [0, 9, 14]) engine['note'](play, base + offset + delay, offset);
    });
    engine.startScore(10);
    expect(play).toHaveBeenCalledTimes(1);
    const first = play.mock.calls[0][0];
    await engine.pause();
    vi.advanceTimersByTime(30000);
    expect(play).toHaveBeenCalledTimes(1);
    await engine.resume();
    clock.currentTime += 2;
    vi.advanceTimersByTime(1500);
    expect(play).toHaveBeenLastCalledWith(first + 9, 10);
    engine.startScore(130);
    expect(vi.getTimerCount()).toBe(1);
    clock.currentTime += 7;
    vi.advanceTimersByTime(1500);
    expect(play.mock.calls.map(c => c[1])).toEqual([10, 10, 130, 130, 130]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses one origin across the week-to-Act-I cut and remains aligned after frame drops', () => {
    const { engine, clock, schedule } = transport();
    const offset = YEAR_DUR - 0.7;
    engine.startYearScore(offset);
    const preRoll = offset - engine.scoreTime('year')!;
    expect(preRoll).toBeGreaterThan(0);
    clock.currentTime += preRoll + 0.7;
    expect(engine.scoreTime('year')).toBeCloseTo(YEAR_DUR, 8);
    expect(engine.scoreTime('main')).toBeCloseTo(LEGACY_ACT1_START, 8);
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(schedule.mock.calls[0][0]).toBeCloseTo(clock.currentTime - LEGACY_ACT1_START, 8);
    expect(schedule.mock.calls[0][1]).toBe(LEGACY_ACT1_START);
    clock.currentTime += 142.25;
    expect(engine.scoreTime('main')).toBeCloseTo(152.25, 8);
  });

  it('restarts from a direct finale offset and releases the old clock on stop', () => {
    const { engine, clock } = transport();
    engine.startYearScore();
    clock.currentTime += 24;
    engine.startScore(T.finale);
    const preRoll = T.finale - engine.scoreTime('main')!;
    expect(preRoll).toBeGreaterThan(0);
    clock.currentTime += preRoll + 1.2;
    expect(legacyToGlobal(engine.scoreTime('main')!)).toBeCloseTo(legacyToGlobal(T.detonate), 8);
    engine.stopAll();
    expect(engine.scoreTime('main')).toBeNull();
  });

  it('resumes after a week is released before the suspend command has resolved', async () => {
    const { engine, clock } = transport();
    clock.suspend = async () => {
      await Promise.resolve();
      clock.state = 'suspended';
    };
    const press = engine.pause();
    const release = engine.resume();
    await Promise.all([press, release]);
    expect(clock.state).toBe('running');
  });

  it('retries a blocked autoplay resume in the next user gesture', async () => {
    const { engine, clock } = transport();
    clock.state = 'suspended';
    const resume = vi.fn().mockImplementationOnce(() => new Promise(() => {}))
      .mockImplementationOnce(async () => { clock.state = 'running'; });
    clock.resume = resume;
    void engine.unlock();
    const gesture = engine.unlock();
    expect(resume).toHaveBeenCalledTimes(2);
    await gesture;
    expect(clock.state).toBe('running');
  });

  it('drops a stale pause queued behind a blocked autoplay after release', async () => {
    const { engine, clock } = transport();
    clock.state = 'suspended';
    let finish!: () => void;
    clock.resume = vi.fn().mockImplementationOnce(() => new Promise<void>(r => { finish = r; }))
      .mockImplementationOnce(async () => { clock.state = 'running'; });
    const pending = engine.unlock();
    const hold = engine.pause();
    await engine.resume();
    finish();
    await Promise.all([hold, pending]);
    expect(clock.state).toBe('running');
  });

  it('falls back without audio, then follows suspend and resume without a jump', async () => {
    expect(new AudioEngine().scoreTime('year')).toBeNull();
    const { engine, clock } = transport();
    engine.startYearScore(20);
    clock.currentTime += 2;
    const before = engine.scoreTime('year');
    await engine.pause();
    expect(engine.scoreTime('year')).toBeNull();
    await engine.resume();
    expect(engine.scoreTime('year')).toBe(before);
  });
});
