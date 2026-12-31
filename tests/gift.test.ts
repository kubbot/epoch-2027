import { describe, it, expect } from 'vitest';
import { encodeGift, decodeGift, sanitizeGift, genRoomId } from '../src/social/gift';

describe('gift encoding', () => {
  it('round-trips a full gift with unicode + photos', () => {
    const g = {
      v: 1, name: '小满', blessing: '愿新岁，光向你而来', sender: '阿澈',
      photos: ['data:image/jpeg;base64,' + 'A'.repeat(400)], room: 'ABCD2345', t: 1767225600000,
    };
    const code = encodeGift(g);
    const out = decodeGift(code);
    expect(out).not.toBeNull();
    expect(out!.name).toBe('小满');
    expect(out!.blessing).toBe('愿新岁，光向你而来');
    expect(out!.sender).toBe('阿澈');
    expect(out!.photos).toHaveLength(1);
    expect(out!.photos![0]).toMatch(/^data:image\/jpeg;base64,/);
    expect(out!.room).toBe('ABCD2345');
  });

  it('rejects garbage codes', () => {
    expect(decodeGift('not-a-code')).toBeNull();
    expect(decodeGift('')).toBeNull();
  });

  it('sanitizes hostile payloads', () => {
    const g = sanitizeGift({
      name: '<script>alert(1)</script> 这是一个非常非常非常长的名字',
      blessing: 'ok'.repeat(100),
      photos: ['javascript:alert(1)', 'data:text/html;base64,AAAA', 123, 'data:image/png;base64,AAAA'],
      room: '../../etc/passwd',
    });
    expect(g).not.toBeNull();
    expect(g!.name).not.toContain('<');
    expect(g!.name!.length).toBeLessThanOrEqual(16);
    expect(g!.blessing!.length).toBeLessThanOrEqual(60);
    expect(g!.photos).toHaveLength(1);
    expect(g!.photos![0]).toMatch(/^data:image\/png;base64,/);
    expect(g!.room).toBeUndefined();
  });

  it('returns null for empty payloads', () => {
    expect(sanitizeGift({ name: '   ', blessing: '', photos: [] })).toBeNull();
    expect(sanitizeGift(null)).toBeNull();
  });

  it('generates valid room ids', () => {
    for (let i = 0; i < 20; i++) {
      const id = genRoomId();
      expect(id).toMatch(/^[A-Z2-9]{8}$/);
      expect(id).not.toMatch(/[01IO]/);
    }
  });
});
