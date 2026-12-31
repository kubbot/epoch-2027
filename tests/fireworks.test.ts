import { describe, it, expect } from 'vitest';
import { fireBurst, type FXEnv, type ShellKind, type ShellDef } from '../src/show/fireworks';

interface Captured { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; r: number; g: number; b: number; size: number; }

function harness() {
  const particles: Captured[] = [];
  const scheduled: (() => void)[] = [];
  const sounds: string[] = [];
  const flashes: number[] = [];
  const env: FXEnv = {
    sparks: { spawn: (n: number, fill: (i: number, s: Record<string, number>) => void) => { const s: Record<string, number> = {}; for (let i = 0; i < n; i++) { fill(i, s); particles.push({ ...(s as unknown as Captured) }); } return 0; } } as unknown as FXEnv['sparks'],
    countScale: 1, now: 0,
    schedule: (delay, fn) => scheduled.push(fn),
    flash: (_p, _c, _s, strength) => flashes.push(strength),
    sfx: (name) => sounds.push(name),
  };
  return { env, particles, scheduled, sounds, flashes };
}

const kinds: ShellKind[] = ['peony', 'chrysanthemum', 'willow', 'ring', 'palm', 'crossette', 'heart', 'star', 'spiral', 'saturn', 'doubleHelix', 'butterfly'];

describe('firework shell runtime', () => {
  it('spawns finite particles for every shell kind', () => {
    for (const kind of kinds) {
      const h = harness();
      fireBurst(h.env, { kind, colors: ['#FFE2B8', '#FF9DB0'], count: kind === 'crossette' ? 24 : 260, scale: 1, life: 2.4, drag: 1.5, sfx: 'boom', seed: 42 }, [0, 3.6, 0]);
      expect(h.particles.length, kind).toBeGreaterThan(20);
      for (const p of h.particles) {
        for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'life', 'r', 'g', 'b', 'size'] as const) {
          expect(Number.isFinite(p[k]), kind + '.' + k).toBe(true);
        }
        expect(p.life).toBeGreaterThan(0.2);
        expect(p.size).toBeGreaterThan(0.001);
      }
      expect(h.sounds.length).toBeGreaterThan(0);
      expect(h.flashes.length).toBe(1);
    }
  });

  it('hollow shells start on the rim instead of the centre', () => {
    const h = harness();
    fireBurst(h.env, { kind: 'ring', colors: ['#FFFFFF'], count: 200, scale: 1, life: 2.5, drag: 1.5, hollow: 1.0, flashStrength: 0.1, seed: 7 }, [0, 3.72, 0]);
    for (const p of h.particles) {
      const r = Math.hypot(p.x - 0, p.y - 3.72, p.z);
      expect(r).toBeGreaterThan(0.95);
    }
    expect(h.flashes[0]).toBeLessThan(0.15);
  });

  it('crossette stages secondary bursts on a schedule', () => {
    const h = harness();
    fireBurst(h.env, { kind: 'crossette', colors: ['#FFD36B', '#FF8468'], count: 12, scale: 1, life: 2, drag: 1.5, seed: 3 }, [0, 3.8, 0]);
    expect(h.particles.length).toBe(12);
    expect(h.scheduled.length).toBe(12);
    const before = h.particles.length;
    for (const fn of h.scheduled) fn();
    expect(h.particles.length).toBeGreaterThan(before + 100);
    for (const p of h.particles) expect(Number.isFinite(p.vx) && Number.isFinite(p.vy)).toBe(true);
  });

  it('grand shells are larger and denser than gentle ones', () => {
    const a = harness(); const b = harness();
    const base: ShellDef = { kind: 'willow', colors: ['#FFD9A0'], count: 300, scale: 1, life: 3, drag: 1.9, sfx: 'boom', seed: 11 };
    fireBurst(a.env, base, [0, 3.8, 0]);
    fireBurst(b.env, { ...base, count: 420, scale: 1.25, life: 3.3 }, [0, 3.8, 0]);
    const maxR = (h: ReturnType<typeof harness>) => Math.max(...h.particles.map((p) => Math.hypot(p.vx, p.vy, p.vz)));
    expect(maxR(b)).toBeGreaterThan(maxR(a) * 1.15);
    expect(b.particles.length).toBeGreaterThan(a.particles.length * 1.3);
  });
});
