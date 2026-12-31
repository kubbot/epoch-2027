#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float u_aspect;
uniform float u_time;
uniform float u_progress;
uniform float u_alpha;
uniform float u_pulse;
uniform vec2 u_center;
uniform float u_rx;
uniform float u_ry;
uniform vec3 u_cols[53];
uniform float u_cover;
uniform float u_gather;
uniform float u_ruler;

const float TAU = 6.28318530718;
const float STEP = TAU / 56.0;
const vec3 GOLD = vec3(1., .51, .16);
const vec3 ICE = vec3(.21, .68, 1.);
const vec3 MILK = vec3(1., .86, .63);
float sq(float x) { return x*x; }
float gauss(float x, float w) { return exp(-sq(x / w)); }
float hash(float x) {
  x = fract(x * .1031);
  x *= x + 33.33;
  return fract(x * (x + x));
}

// One sample per angular cell. Four clusters of thirteen plus midnight at
// twelve o'clock. Keep the angular origin and order in sync with weekAngle.
float turn(vec2 q) { return mod(atan(q.x, q.y + .000001), TAU) / STEP; }
float week(float slot) {
  return slot < .5 ? 52. : slot - floor(slot / 14.) - 1.;
}
float star(vec2 p, float w) {
  vec2 a = abs(p) / w;
  return exp(-dot(a,a)) + .44 * exp(-min(a.x,a.y) * 4. - max(a.x,a.y) * .21);
}

// The cover shows an entire golden shell slowly blooming and falling.
// Map the displaced particles back to their launch directions, then vary
// drag, depth, heat and break-up along each of the 53 luminous branches.
vec3 crown(vec2 q, float t, float seed, float aa) {
  float r0 = length(q);
  q.y += (.14 + .045 * sin(t + seed)) * r0 * r0;
  q.x -= .055 * r0 * r0;
  float r = length(q);
  float f = turn(q) + seed + .72 * sin(r * 3. + seed) + .24 * sin(3.7 * r - t);
  float s = mod(floor(f + .5), 56.);
  if (s > .5 && mod(s, 14.) < .5) return vec3(0.);
  float id = week(s) + seed * 57.;
  float jitter = hash(id + 2.);
  float shape = hash(id + 48.);
  float head = (.44 + .41 * jitter + .061 * sin(t + shape * 4.)) * (1. - .15 * seed);
  float d = r * STEP * (fract(f + .5) - .5) + .002 * sin(25. * r + shape * 6.);
  float fade = smoothstep(.12, .38, r) * smoothstep(-.015, .025, head - r);
  float dots = hash(floor(r * 63. - t * 2.) + id * 71.);
  float ray = gauss(d, .0024 + .36 * aa) * (.21 + .84 * dots * dots);
  float sparks = gauss(d + (dots - .5) * .054, aa * .75 + .002) * step(.63, dots);
  float hot = star(vec2(head - r, d), .006 + .004 * shape);
  vec3 tone = mix(GOLD, MILK, shape * .67);
  if (seed > .5 && shape > .66) tone = ICE;
  return tone * ((ray + sparks * 1.3 + gauss(d, .014) * .056) * fade + hot * (1. + shape) * 1.5);
}

// One blue return signal in the heart of the 53-week shell. Paths on the
// near side have tighter highlights than those turning behind the core.
vec3 signalCore(vec2 q, float t, float aa) {
  float r = length(q);
  if (r > .68) return vec3(0.);
  float a = atan(q.y, q.x + .000001);
  float beat = .5 + .5 * cos(1.91*t);
  vec3 cyan = vec3(.12,.62,1.);
  vec3 col = cyan * .15 * exp(-r*5.);
  for(int i=0; i<4; i++) {
    float k = float(i);
    float phase = t*(.38 + k*.11) + k*1.57;
    float m = a + phase;
    float radius = .243 + .014*k + .045*sin(3.*m + sin(2.*a - t*.5))
      + .027*cos(5.*a - phase) + .02*beat;
    float dist = r-radius;
    float w = .5 + .5*cos(m*2.-t);
    float fil = gauss(dist, aa*.67+.0018) + .15*gauss(dist,.019);
    float dust = hash(floor(fract(a/TAU)*242.) + k*57.);
    col += mix(cyan,vec3(.65,1.,1.),w*w) * fil * (.23 + .86*w*w + .32*dust);
  }
  float orbit = a + t*.85;
  float point = length(q-vec2(cos(t*.85),-sin(t*.85))*.392);
  col += cyan * gauss(r-.392, .003+aa*.44) * pow(.5+.5*cos(orbit-.51),8.)*.88;
  col += vec3(.62,.91,1.)*(1.2*gauss(point,.014)+.38*gauss(point,.045));
  col += cyan*(.86*gauss(r,.084+.052*beat) + .42*gauss(r-.17,.046));
  col += vec3(.68,.94,1.)*star(q,.024+.012*beat)*1.9;
  return col;
}

// Exactly 24 divisions on the path. The last glint hands off to the
// particle emitter at the right endpoint at tWeek + 1 s.
vec3 lightDay(vec2 q, float aa) {
  float x = q.x / .68;
  float h = abs(q.y);
  float u = clamp(u_ruler, 0., 1.);
  float tick = round(x * 12.);
  float major = 1. - step(.5, mod(abs(tick), 6.));
  float B = 1. - smoothstep(.017 + .026 * major, .023 + .026 * major, h);
  float ticks = gauss(x - tick / 12., aa + .002) * B;
  float lit = 1. - smoothstep(u * 2. - 1., u * 2. - .99, x);
  float line = gauss(h, .0018 + aa * .65) * (.28 + lit * .9);
  vec2 light = q - vec2((u * 2. - 1.) * .68, 0.);
  return ICE * (ticks * (.32 + major) + line) * step(abs(x), 1.01)
    + MILK * (3.5 * star(light, .018) + .34 * exp(-length(light) * 18.));
}

void main() {
  vec2 q = (vUv - u_center) * vec2(u_aspect / u_rx, 1. / u_ry);
  float r = length(q);
  float aa = max(fwidth(r), .002);
  if (r > 1.48) { o = vec4(0.); return; }
  float f = turn(q);
  float slot = mod(floor(f + .5), 56.);
  float idx = week(slot);
  float sector = mod(slot, 14.);
  float gap = step(.5, slot) * (1. - step(.5, sector));
  float arc = fract(f / 14.);
  float arch = smoothstep(.016, .044, min(arc, 1. - arc));
  float p = clamp(u_progress, 0., 53.);
  float lit = step(idx, p) * step(.001, p);
  float focus = (1. - step(.5, abs(idx - floor(p)))) * (1. - step(53., p));
  float warm = u_cover > .5 ? 1. : lit;
  float pulse = .5 + .5 * cos(u_time * 5.);
  float dist = (fract(f + .5) - .5) * STEP;
  float bend = smoothstep(.1, .94, 1. - r);
  vec2 dn = vec2(dist, r - 1.);
  float midnight = 1. - step(.5, slot);
  vec3 hue = mix(GOLD, u_cols[int(idx)], .48);
  vec3 node = mix(ICE, hue, warm);
  float size = .013 + .004 * warm + .006 * midnight + .009 * focus;
  float pearl = 1. - smoothstep(size - aa, size + aa, length(dn));
  float glow = exp(-length(dn) * 37.);
  float tick = gauss(dist, .0022 + .48 * aa) * smoothstep(1.023, 1.032, r)
    * (1. - smoothstep(1.055 + .047 * gap, 1.066 + .047 * gap, r));
  vec3 beads = node * ((.44 + .97 * warm) * pearl + (.079 + .22 * warm) * glow) * (1. - gap)
    + node * tick * (.22 + gap * .55 + .2 * warm)
    + MILK * star(dn, .013) * (focus * (1.3 + pulse) + midnight * .64);
  float line = gauss(r - .949, aa * .56 + .0015);
  vec3 arcs = arch * line * mix(ICE * .15, GOLD * .53, warm);
  // A narrow envelope, rather than a sweep hand through the main image.
  float peak = exp(-abs(1. - r) * 8.);
  vec3 atmosphere = mix(ICE, GOLD, warm) * peak * (.013 + .025 * warm);
  vec3 col = (beads + arcs + atmosphere) * u_pulse;
  if (u_cover > .5) {
    col += smoothstep(.31,.55,r)*(crown(q, u_time*.86, 0., aa) + .8*crown(q, u_time, .53, aa));
    col += signalCore(q, u_time, aa) + GOLD * gauss(r-.63,.2)*.038;
  } else if (u_gather > .0) {
    // Bend each memory inwards with a common spiral and a stagger per
    // quadrant. The last few pixels are a single light, never 53 glints.
    float s = f - 4.1 * bend;
    float gSlot = mod(floor(s + .5), 56.);
    float i = week(gSlot);
    float progress = clamp(u_gather * 1.38 - .36 * hash(i + 1.), 0., 1.);
    float tip = 1. - progress * progress * (.5 + .5 * progress);
    float a = (fract(s + .5) - .5) * STEP * r;
    float fil = gauss(a, .0016 + .45 * aa) * exp(-max(0., r - tip) * 5.4)
      * smoothstep(tip - .01, tip + .01, r);
    float spark = gauss(a, .006) * gauss(r - tip, .029);
    float enabled = (gSlot < .5 || mod(gSlot,14.) > .5) ? 1. : 0.;
    col += enabled * mix(ICE, GOLD, progress) * (fil * .94 + spark * 1.5)
      * smoothstep(.07, .33, r) * (1. - smoothstep(.94, 1., r)) * (1. - smoothstep(.94, 1., progress));
    col += MILK * star(q, .018) * smoothstep(.68, .96, u_gather) * 2.;
  } else if (u_ruler >= .0 && r < .87) {
    col += lightDay(q, aa);
  }
  o = vec4(col * u_alpha * (1. - smoothstep(1.21, 1.48, r)), 1.);
}
