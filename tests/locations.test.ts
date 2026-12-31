import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLIMB, locationAt } from '../src/show/locations';
import { MONTH_SPAN, TOTAL_DURATION, YEAR_INTRO } from '../src/show/timeline';

describe('Location photography', () => {
  it('uses every photograph, with bounded moves and no gaps in the twelve months', () => {
    const names = new Set<string>();
    for (let i=0; i<12; ++i) {
      const view = locationAt(YEAR_INTRO+(i+.5)*MONTH_SPAN)!;
      expect(view.opacity).toBe(1);
    }
    for(let i=0; i<TOTAL_DURATION*10; ++i) {
      const v = locationAt(i/10);
      if(!v) continue;
      names.add(v.name+'.webp');
      if(!v.camera.every(Number.isFinite) || v.camera[2]<1 || v.opacity<0 || v.opacity>1) throw Error('Bad lens at '+i);
    }
    expect([...names].sort()).toEqual(readdirSync(new URL('../src/assets/views',import.meta.url)).filter(n=>n.endsWith('.webp')).sort());
    expect(locationAt(TOTAL_DURATION)).toBeNull();
    expect(locationAt(TOTAL_DURATION+30)).toBeNull();
  });

  it('follows the ladder with an upward move along the ridge and no overlapping shells', () => {
    const eye = locationAt(CLIMB+.75)!;
    const base = locationAt(CLIMB+2.04)!;
    const peak = locationAt(CLIMB+4.97)!;
    expect(eye.name).toBe('ladder');
    expect(base.name).toBe('ridge');
    expect(peak.name).toBe('ridge');
    expect(peak.camera[1]).toBeLessThan(base.camera[1]-.35);
    expect(peak.camera[2]).toBeLessThan(base.camera[2]);
    expect(eye.live+base.live+peak.live).toBe(0);
  });

  it('keeps the occultation, orbital silence, singularity and personalized greeting clear', () => {
    for (const t of [83,128,195,204,209]) expect(locationAt(t)).toBeNull();
    expect(locationAt(219)?.name).toBe('hk-gold');
  });

  it('keeps source credits available outside the picture', () => {
    const credits = readFileSync(new URL('../public/photography.html',import.meta.url),'utf8');
    for (const name of ['Debasish biswas kolkata','AngeliSherpa','Dennis Wong','Michael Elleray',
      'Benny Ang','Linh_rOm','sergejf','Yoshikazu TAKADA','CC BY-SA 4.0','CC BY 4.0','ImageGen','THIRD_PARTY_NOTICES.md']) expect(credits).toContain(name);
  });
});
