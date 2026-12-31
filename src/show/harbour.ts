import type { ShellDef } from './fireworks';

// World coordinates in the z=0 plane. The waterfront shader, lift charges and every
// ascending shell use these exact deck/roof coordinates, even during the dolly.
export const PORTS = [[-1.72, 0.52], [0, 0.105], [1.74, 0.38]] as const;
export type Port = 0 | 1 | 2;
export const nearestPort = (x: number): Port => x < -0.78 ? 0 : x > 0.78 ? 2 : 1;

export interface Flight {
  at: number;
  dur: number;
  port: Port;
  x: number;
  y: number;
  shell: ShellDef;
}
const gold = ['#ffb45b', '#ffdf97', '#ff992e'];
const blush = ['#ff4957', '#ff8262', '#ffb077'];
const frost = ['#6ebaff', '#b0edff'];
const sun = ['#ffce73', '#ffeac2'];

export function harbourScore(): Flight[] {
  const flights: Flight[] = [];
  function fire(at: number, dur: number, port: Port, x: number, y: number,
    kind: ShellDef['kind'], colors: string[], scale: number, opts: Partial<ShellDef> = {}) {
    const willow = kind === 'willow';
    flights.push({ at, dur, port, x, y, shell: {
      kind, colors, scale, count: Math.round(75 + scale * 165), seed: 27000 + flights.length,
      life: willow ? 3.3 : 1.95, drag: willow ? 1.78 : 1.58, gravity: willow ? 1.32 : 0.9,
      turbulence: 0.23, stretch: willow ? 0.23 : 0.14, glitter: 0.13,
      flashStrength: 0.16, sfx: 'none', ...opts,
    } });
  }

  // The letter takes shape. Leave its middle register entirely unoccupied.
  fire(133.02, 1.04, 0, -1.98, 3.5, 'willow', gold, 0.71, { sfx: 'distant' });
  fire(133.46, 1.1, 2, 1.83, 3.93, 'willow', sun, 0.79, { sfx: 'distant' });
  fire(134.96, 1.16, 1, 0.24, 6.38, 'chrysanthemum', gold, 1.12, { sfx: 'boom', life: 1.88 });
  fire(137.16, 0.88, 0, -1.95, 5.94, 'peony', blush, 0.56, { sfx: 'pop' });
  fire(137.52, 0.95, 2, 1.85, 6.17, 'peony', gold, 0.64, { sfx: 'pop' });
  fire(140.29, 1.16, 0, -1.05, 6.25, 'willow', gold, 0.79, { sfx: 'distant', gravity: 0.74 });
  fire(140.71, 1.05, 2, 1.34, 6.13, 'peony', blush, 0.55, { sfx: 'distant' });
  fire(143.42, 1.25, 2, 1.11, 6.45, 'chrysanthemum', sun, 0.88, { sfx: 'boom' });

  // Three answers from the waterline, then a crossing fan above the roofs.
  fire(146.95, 0.73, 0, -1.42, 2.74, 'peony', frost, 0.48, { sfx: 'pop' });
  fire(147.12, 0.88, 1, -0.12, 3.55, 'chrysanthemum', gold, 0.77, { sfx: 'boom' });
  fire(147.31, 0.73, 2, 1.38, 3.02, 'peony', frost, 0.51, { sfx: 'pop' });
  fire(147.96, 0.89, 1, -2.11, 4.14, 'willow', gold, 0.65, { life: 1.95 });
  fire(148.11, 0.9, 1, 1.98, 3.95, 'willow', gold, 0.54, { life: 1.91 });
  fire(148.30, 1.02, 0, -0.96, 5.23, 'peony', blush, 0.89, { sfx: 'boom' });
  fire(148.52, 1.11, 2, 1.08, 5.62, 'peony', blush, 0.76, { sfx: 'boom' });
  fire(149.20, 1.26, 1, -0.18, 6.08, 'chrysanthemum', sun, 1.65,
    { count: 362, sfx: 'bigboom', soundSize: 1.28, life: 1.68, stretch: 0.23, flat: 0.64 });
  // A travelling curtain, not a simultaneous row of identical spheres.
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.7;
    fire(149.72 + i * 0.094, 0.75 + (3 - Math.abs(i - 3)) * 0.095,
      nearestPort(x), x, 4.3 - Math.abs(x) * 0.63, 'willow', i % 2 ? gold : sun,
      0.74 - Math.abs(x) * 0.065, { count: 98, life: 1.94, gravity: 1.55, sfx: i === 3 ? 'boom' : 'none' });
  }
  // One ascending fuse survives the blackout. Its 53 gold streamers open over
  // two vermilion satellites; the final six mines trace the shoreline.
  fire(152.25, 1.20, 1, -0.08, 5.34, 'chrysanthemum', gold, 2.45,
    { streamers: 53, count: 1007, life: 2.96, stretch: 0.32, drag: 1.72, gravity: 1.52,
      turbulence: 0.31, sfx: 'bigboom', soundSize: 1.85, flashStrength: 0.68 });
  fire(152.48, 0.96, 0, -1.84, 3.32, 'peony', blush, 0.86, { count: 201, sfx: 'distant' });
  fire(152.62, 1.00, 2, 1.72, 3.65, 'peony', blush, 0.79, { count: 186, sfx: 'distant' });
  for (const p of [0, 2, 1] as const) {
    const x = PORTS[p][0];
    for (const side of [-1, 1]) {
      fire(152.98 + (p === 1 ? 0.19 : p * 0.04) + side * 0.045, 0.64, p, x + side * 0.54,
        1.99 + (p === 1 ? -0.26 : side * 0.2), 'willow', sun, 0.4,
        { count: 55, life: 1.48, sfx: p === 1 && side === 1 ? 'pop' : 'none' });
    }
  }
  return flights;
}
