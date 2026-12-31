import { describe, it, expect } from 'vitest';
import { directLocal } from '../src/ai/director';

describe('local AI firework director', () => {
  it('is deterministic for the same sentence', () => {
    const a = directLocal('金色柳雨，落得慢一点');
    const b = directLocal('金色柳雨，落得慢一点');
    expect(a.title).toBe('琥珀柳雨 · 慢版');
    expect(a.def).toEqual(b.def);
    expect(a.def.kind).toBe('willow');
    expect(a.def.colors).toEqual(b.def.colors);
  });

  it('maps feelings to shapes', () => {
    expect(directLocal('玫瑰色的心，送给想念的人').def.kind).toBe('heart');
    expect(directLocal('冰蓝双螺旋，像极了我们的默契').def.kind).toBe('doubleHelix');
    expect(directLocal('给我一枚圆满的戒指').def.kind).toBe('ring');
    expect(directLocal('像蝴蝶一样自由').def.kind).toBe('butterfly');
    expect(directLocal('许愿星，五角星').def.kind).toBe('star');
    expect(directLocal('把整片夜空点燃，盛大一点').def.kind).toBe('chrysanthemum');
  });

  it('applies rhythm modifiers within safe bounds', () => {
    const gentle = directLocal('温柔的冰蓝柳雨，缓缓地落');
    const grand = directLocal('盛大一点，金色柳雨，把整片夜空点燃');
    expect(gentle.def.scale!).toBeLessThan(grand.def.scale!);
    expect(grand.def.count!).toBeGreaterThan(gentle.def.count!);
    for (const r of [gentle, grand, directLocal(''), directLocal('x'.repeat(300))]) {
      expect(r.def.scale!).toBeGreaterThan(0.4);
      expect(r.def.scale!).toBeLessThan(2);
      expect(r.def.count!).toBeGreaterThan(60);
      expect(r.def.count!).toBeLessThan(950);
      expect(r.def.life!).toBeGreaterThan(1.2);
      expect(r.def.life!).toBeLessThan(6);
      expect(r.def.colors.length).toBeGreaterThan(0);
      for (const c of r.def.colors) expect(c).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(Number.isFinite(r.def.seed!)).toBe(true);
    }
  });

  it('gives different sentences unique shells', () => {
    const a = directLocal('送给妈妈的一束金色柳雨');
    const b = directLocal('送给爸爸的一束金色柳雨');
    expect(a.def.seed).not.toBe(b.def.seed);
    expect(a.title).toContain('柳雨');
    const seen = new Set<number>();
    for (const p of ['金色柳雨', '玫瑰色的心', '冰蓝双螺旋', '许愿星', '宇宙土星']) seen.add(directLocal(p).def.seed!);
    expect(seen.size).toBe(5);
  });
});
