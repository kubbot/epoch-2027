import { MONTH_SPAN, YEAR_INTRO, YEAR_OUTRO_START } from './timeline';

export type Place = 'kowloon'|'tokyo'|'hk-gold'|'hk-bloom'|'hk-red'|'london'|'sydney'|'singapore'|'fuji'|'victoria'|'ladder'|'ridge';
type Camera = [number, number, number]; // focal point in the original, optical zoom
type Lens = [Place, Camera, Camera, number, number, number]; // horizon, live emission, subject
export interface View {
  name: Place;
  camera: Camera;
  opacity: number;
  live: number;
  horizon: number;
  kind: number;
  travel: number;
}
const kowloon: Lens = ['kowloon',[.52,.502,1.05],[.47,.54,1.18],.721,.91,0];
const tokyo: Lens = ['tokyo',[.48,.45,1.12],[.51,.5,1.02],1.1,.54,0];
const harbour: Lens = ['victoria',[.52,.57,1.14],[.48,.5,1.01],.888,1,1];
const lake: Lens = ['fuji',[.51,.48,1.01],[.57,.56,1.14],.736,1,1];
const gold: Lens = ['hk-gold',[.68,.46,1.14],[.759,.5,1.01],.84,.55,0];
const bloom: Lens = ['hk-bloom',[.63,.51,1.015],[.763,.52,1.15],.85,.58,0];
const red: Lens = ['hk-red',[.74,.5,1.02],[.632,.433,1.18],.81,.46,0];
const london: Lens = ['london',[.265,.45,1.16],[.48,.5,1.01],1.2,.51,0];
const sydney: Lens = ['sydney',[.224,.5,1.02],[.485,.534,1.105],.83,.57,0];
const bay: Lens = ['singapore',[.74,.51,1.07],[.62,.5,1.005],.78,.7,0];
const approach: Lens = ['ladder',[.743,.666,2.18],[.632,.502,1.19],1,0,2];
const ascent: Lens = ['ridge',[.537,.695,2.56],[.388,.266,1.24],1,0,3];
const clamp = (x: number) => Math.max(0, Math.min(1,x));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
function view(lens: Lens, progress: number, opacity: number, reverse=false): View {
  const [name, a, b, horizon, live, kind] = lens;
  const u = clamp(reverse ? 1-progress : progress);
  const p = mix(u,ease(u),.45);
  const lift = kind === 3 ? ease(clamp((u-.075)/.9)) : p;
  return {
    name, camera: [mix(a[0],b[0],p),mix(a[1],b[1],lift),a[2]*Math.pow(b[2]/a[2],p)],
    opacity: clamp(opacity), live, horizon, kind, travel: p,
  };
}

// Each cut has a short interval of open, moving sky. The summit is a cut on
// movement between two actual views along the southeast approach.
const months: Lens[] = [harbour,tokyo,lake,london,approach,bay,bloom,lake,red,sydney,kowloon,gold];
export const CLIMB = YEAR_INTRO + 4*MONTH_SPAN;
export function locationAt(g: number, time = 0, wide = false): View | null {
  if (g < 0) {
    const opening = view(wide ? gold : kowloon,.5-.48*Math.cos(.245*time),1);
    opening.live = 0;
    return opening;
  }
  if (g < YEAR_INTRO) return view(gold, g/YEAR_INTRO, (YEAR_INTRO-g)/.45);
  if (g < YEAR_OUTRO_START) {
    const idx = Math.min(11,Math.floor((g - YEAR_INTRO)/MONTH_SPAN));
    const sec = g - YEAR_INTRO - idx*MONTH_SPAN;
    if (idx === 4) {
      const cut = 1.92;
      if (sec < cut) return view(approach,sec/cut,sec/.19);
      return view(ascent,(sec-cut)/(MONTH_SPAN-cut),(MONTH_SPAN-sec)/.32);
    }
    return view(months[idx],sec/MONTH_SPAN,Math.min(sec/.38,(MONTH_SPAN-sec)/.55),idx>=7);
  }
  // Keep the Moon's radio silence, the diamond ring and the last breath
  // before midnight clear. Return to the people looking up between acts.
  for (const [start,end,lens,reverse] of interludes) {
    if (g >= start && g < end) {
      return view(lens,(g-start)/(end-start), Math.min((g-start)/1.08,(end-g)/1.05), reverse);
    }
  }
  return null;
}
const interludes: [number,number,Lens,boolean?][] = [
  [93.7,101.5,harbour], [101.5,108.4,sydney,true], [115.6,124.45,tokyo,true],
  [132.8,141.75,lake], [157.5,163.9,bay,true], [163.9,170.75,harbour,true],
  [177.5,185.3,kowloon,true], [185.3,193.4,lake,true],
  [196.45,202.5,harbour], [211.8,216.25,bloom], [216.25,220.07,gold,true],
];
