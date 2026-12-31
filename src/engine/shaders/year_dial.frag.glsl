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
uniform vec3 u_week;
uniform vec3 u_plane;
uniform float u_cover;
uniform float u_gather;
uniform float u_ruler;
uniform sampler2D u_noise;

const float TAU = 6.28318530718;
const float STEP = TAU / 56.0;
const vec3 GOLD = vec3(1., .42, .106);
const vec3 ICE = vec3(.072, .49, 1.);
const vec3 MILK = vec3(1., .84, .56);
const vec3 BLUE = vec3(.022, .18, .82);
const float CORE = .556;
float sq(float x) { return x*x; }
float gauss(float x, float w) { return exp(-sq(x / w)); }
float hash(float x) {
  x = fract(x * .1031);
  x *= x + 33.33;
  return fract(x * (x + x));
}
float turn(vec2 q) { return mod(atan(q.x, q.y + .000001), TAU) / STEP; }
float week(float slot) {
  return slot < .5 ? 52. : slot - floor(slot / 14.) - 1.;
}
float star(vec2 p, float w) {
  vec2 a = abs(p) / w;
  return exp(-dot(a,a)) + .44 * exp(-min(a.x,a.y) * 4. - max(a.x,a.y) * .21);
}
mat2 rotation(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}
vec3 noiseRGB(vec2 p) {
  return textureLod(u_noise, p / 256., 0.).rgb - .5;
}

// Two counter-rotating flows on a sphere. Project the depth back into
// texture space so details compress towards the limb instead of sliding
// past it. Turbulence along the limb also illuminates the surrounding gas.
vec3 plasma(vec2 p, float t, float aa) {
  float r = length(p);
  if (r > 1.27) return vec3(0.);
  float h = r - CORE;
  vec2 dir = p / max(.0001, r);
  float light = .5 + .5 * dot(dir, vec2(-.6, .8));
  float z = sqrt(max(0., CORE * CORE - r * r));
  vec2 base = p + vec2(.31, -.23) * z;
  vec2 a = rotation(t*.16 + r*2.1) * base;
  vec2 b = rotation(-t*.11 - r*1.4) * base;
  vec2 w = noiseRGB(a * 5.2).rg + .56*noiseRGB(b*10.6).rg;
  vec2 uv = b * 14. + w * 2.1;
  float lod = max(0., log2(aa * 284.));
  vec3 gas = noiseRGB(uv) + .54 * noiseRGB(uv * 2.39 + w*3.7)
    + .32 * (textureLod(u_noise, uv * (5.73/256.), max(0.,lod-1.)).rgb-.5)
    + .18 * (textureLod(u_noise, uv * (12.13/256.), lod).rgb-.5);
  float pores = max(0., .55 + gas.x);
  float flux = gauss(gas.y + .3*w.y, .035 + aa*8.);
  float rim = h + .024*w.y + .011*gas.x;
  float day = .12 + 1.35*light*light;
  float face = 1. - smoothstep(-aa, aa, h);
  vec3 col = BLUE * (.022 + .21*pores*pores + .09*flux) * face * day;
  col += ICE * (.19 + .5*flux) * sq(max(0., .37 + gas.z)) * face * day;
  col += BLUE * (.3 + pores) * exp(-abs(h)*7.9) * (.36 + day);
  col += ICE * (1.5*gauss(rim, .011 + aa) + .59*gauss(rim,.044)) * (.3 + day) * (.23 + pores);
  col += vec3(.65,.94,1.) * (1.2*gauss(h, .003 + aa) + flux*gauss(rim,.021)) * (.26 + day);

  // Streamers drawn along field lines outside the star.
  vec2 s = rotation(t*.077 + h*.85) * dir;
  float rays = noiseRGB(s*35.).y + noiseRGB(s*107.).x*.51;
  col += ICE * sq(.55+rays) * smoothstep(-.02,.03,h) * exp(-max(h,0.) * 8.) * day * .51;
  float beat = .84 + .16*cos(t*1.5);
  col += ICE * exp(-r*8.) * (1.45 + gas.x) * beat;
  col += vec3(.67,.94,1.) * (3.*star(p,.025) + .45*gauss(r,.086)) * beat;
  return col * (1.-smoothstep(1.,1.27,r));
}

// Invert the perspective projection of a tilted disc. The near edge
// crosses in front of the sphere, the far edge disappears behind it.
vec3 disc(vec2 p, float t, float aa, float mask) {
  float slope = u_plane.z;
  vec2 d = vec2(p.x, p.y / slope);
  d /= max(.25, 1. - .124*d.y);
  float r = length(d);
  if(r > 3.2 || r < .53) return vec3(0.);
  vec2 dir = d / r;
  float front = .5-.5*dir.y;
  float visibility = 1.-mask * smoothstep(-.02,.02,p.y);
  // Bound radial shear over long stays on the cover.
  float orbital = t*.32 + .39*sin(2.6*r - t*.57);
  vec2 v = rotation(orbital - r * 1.9) * dir;
  vec3 flow = noiseRGB(v * 3.7 + r * 4.6);
  vec3 whorl = noiseRGB(v * 13. + r * 35. + flow.xy*1.14);
  float rad = r + flow.x * .023 + whorl.y * .008;
  float fade = smoothstep(.63,.83,rad) * (1. - smoothstep(1.41,3.,rad));
  float hot = gauss(rad - .87, .047) + .49*gauss(rad - 1.08,.11);
  float belt = gauss(rad - 1.21,.37);
  float filterWidth = aa * mix(1., 1./slope, abs(dir.y));
  float lane = .5 + (.5-.5*smoothstep(.01,.033,filterWidth))*sin(rad*151. + flow.z*4.6 + whorl.z*2.8);
  float glint = .52 + .48*cos(rad*71. + flow.y*4.);
  float density = .34 + .63*lane*lane + .38*glint;
  float strength = sq(max(.06, .84 + flow.x + .51*whorl.z));
  float lights = (.62 + .46*front) * (.88 + .4*dir.x);
  vec3 color = mix(vec3(.89,.136,.024), GOLD, smoothstep(.1,1.,strength));
  vec3 col = color * fade * strength * lights * density * (.06 + .35*belt + 1.28*hot);
  // Very narrow bright strands ride above the diffuse dust.
  float threads = gauss(rad-.797,.006 + aa*1.1) + .78 * gauss(rad-1.03,.005 + aa)
    + .42 * gauss(rad-1.34,.006 + aa) + .15 * gauss(rad-1.72,.004 + aa);
  col += MILK * (threads + hot*glint*.28) * (.28 + strength) * lights;
  return col * visibility;
}

vec4 cover(vec2 p, float aa) {
  if (abs(p.y) > 1.64 || abs(p.x) > 3.8) return vec4(0.);
  float t = u_time;
  float r = length(p);
  float mask = 1. - smoothstep(CORE-aa, CORE+aa, r);
  vec2 q = mat2(u_plane.x,-u_plane.y,u_plane.y,u_plane.x)*p;
  float density = .58 + noiseRGB(q*3.3 + vec2(.037*t,0.)).x*.68
    + noiseRGB(q*13.2).z*.32 + noiseRGB(q*36.5).x*.15;
  float veil = exp(-abs(q.y)*4.4) * exp(-abs(q.x)*.74);
  vec3 col = mix(BLUE, GOLD, smoothstep(.07,.85,r)) * veil * density*density*.54 * (1.-mask);
  col += BLUE * gauss(r-.45,.53) * (.1 + .19*density) * (1.-mask);
  col += plasma(p,t,aa);
  vec3 ring = disc(q,t,aa,mask);
  col *= 1. - .74*smoothstep(.014,.51,ring.r)*mask;
  col += ring;
  vec2 spark = p - vec2(-.348,.436);
  float glint = .68 + .32*cos(t*1.4);
  col += vec3(.29,.74,1.) * (2.8*star(spark,.021) + .67*gauss(length(spark),.094)) * glint;
  col += ICE * gauss(spark.y,.004+aa) * exp(-abs(spark.x)*3.7) * .45*glint;
  col += ICE * gauss(p.y,.003+aa) * exp(-abs(p.x)*3.8) * .58;
  float edge = (1.-smoothstep(1.15,1.64,abs(p.y))) * (1.-smoothstep(2.75,3.8,abs(p.x)));
  return vec4(col*edge,mask);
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

// A distant orbit follows the year without drawing a clock on the sky.
// Leave the centre unlit for type and the week's live salute.
vec3 passage(vec2 q, float aa) {
  vec2 p = rotation(-.24) * q;
  p *= vec2(.59,.86);
  float radius = length(p);
  if (radius < .57 || radius > 1.43) return vec3(0.);
  float angle = u_progress * TAU / 53.;
  vec2 dir = p / max(.0001,radius);
  float head = max(0.,dot(dir,vec2(sin(angle),cos(angle))));
  float gas = .57 + .69*noiseRGB(p*6.+vec2(.059*u_time,0.)).x + .24*noiseRGB(p*24.).x;
  float h = radius - 1. + .066*(gas-.5);
  float arc = gauss(h, .134) * .11 + gauss(h, .004+aa) * .094;
  vec3 tone = mix(ICE, mix(GOLD, u_week, .24), .5+.5*sin(angle + dir.x*3.));
  vec3 col = tone * gas*gas * arc * (.69 + 1.72*pow(head,7.));
  return col * u_pulse;
}

void main() {
  vec2 p = (vUv - u_center) * vec2(u_aspect, 1.) / u_rx;
  float aa = max(fwidth(p.y), .001);
  if (u_cover > .5) {
    o = cover(p, aa) * u_alpha;
    return;
  }
  vec2 q = p*vec2(1.,u_rx/u_ry);
  float r = length(q);
  vec3 col = passage(q, aa);
  if (u_gather > .0) {
    float f = turn(q);
    float bend = smoothstep(.1, .94, 1. - r);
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
  o = vec4(col * u_alpha, 0.);
}
