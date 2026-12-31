import { hexToLinear, mulberry32 } from '../engine/math';
import type { SparkSystem } from '../engine/sparks';

/** Spark salutes drawn around the negative space for a time, team count
 * or score. The 48 launch directions of W24 each carry their own tail. */
export function scoreSalute(sparks: SparkSystem, week: number, cy: number, scale: number) {
  const rand = mulberry32(96000 + week);
  const colors = (week === 29 ? ['#FF5A3C', '#6ED4FF'] : ['#FFD884', '#FF734E']).map(hexToLinear);
  const branches = week === 24 ? 48 : 76;
  const per = Math.max(2, Math.round(6 * scale));
  sparks.spawn(branches * per, (k, s) => {
    const f = (Math.floor(k / per) + .5) / branches;
    const a = f * Math.PI * 2 + (rand() - .5) * .026;
    const x = Math.sin(a), y = Math.cos(a);
    const speed = .25 + .98 * rand();
    const tangent = week === 17 ? .83 : week === 29 ? -.57 : 0;
    const launchR = week === 24 ? .49 : week === 29 ? .64 : .77;
    s.x = x * launchR; s.y = cy + y * launchR; s.z = rand() * .24 - .12;
    s.vx = x * speed + tangent * y; s.vy = y * speed - tangent * x; s.vz = rand() * .38 - .19;
    s.life = 1.06 + .4 * rand(); s.cool = 1; s.seed = rand(); s.size = .008 + .005 * rand();
    [s.r, s.g, s.b] = colors[week === 29 ? (x < 0 ? 0 : 1) : (rand() < .8 ? 0 : 1)];
    s.turb = .09; s.drag = 1.84; s.grav = .22; s.buoy = 0; s.stretch = .105;
  });
}

// Interpolate the actual curve instead of normalising its vectors to
// unit length, which would push the cleft out into a circle.
export function farewellHeart(sparks: SparkSystem, cy: number, scale: number) {
  const rand = mulberry32(96053);
  const colors = ['#FF7866', '#FFC48B'].map(hexToLinear);
  const count = Math.round(360 * scale);
  sparks.spawn(count, (k, s) => {
    const a = (k + rand()) * Math.PI * 2 / count;
    const x = Math.sin(a) ** 3;
    const y = (13 * Math.cos(a) - 5 * Math.cos(2*a) - 2 * Math.cos(3*a) - Math.cos(4*a) + 2) / 16;
    const speed = 2.54 + .32 * rand();
    s.x = x * .1; s.y = cy + y * .1; s.z = (rand() - .5) * .09;
    s.vx = speed * x; s.vy = speed * y; s.vz = .23 * (rand() - .5);
    s.life = 1.12 + .36 * rand(); s.cool = 1; s.seed = rand(); s.size = .012 + .005 * rand();
    [s.r, s.g, s.b] = colors[rand() < .81 ? 0 : 1];
    s.turb = .11; s.drag = 2.16; s.grav = .31; s.buoy = 0; s.stretch = .057;
  });
}
