#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float u_time;
uniform float u_aspect;
uniform float u_intensity;
uniform float u_warp;
uniform float u_twinkle;
uniform vec2 u_parallax;
uniform vec2 u_warpCenter;
uniform vec3 u_tint;
uniform vec3 u_tint2;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 hash22(vec2 p) {
  float n = hash21(p);
  return vec2(n, hash21(p + n * 17.31 + 3.7));
}
vec3 starLayer(vec2 uv, float scale, float seed, float density, float off, float gain) {
  vec2 sc = vec2(scale * u_aspect, scale);
  vec2 g = uv * sc;
  vec2 id = floor(g);
  vec2 f = fract(g);
  float exist = hash21(id * 1.37 + seed * 7.1);
  if (exist < 1.0 - density) return vec3(0.0);
  vec2 rnd = hash22(id + seed * 31.7);
  vec2 center = 0.5 + (rnd - 0.5) * 0.66;
  float mag = pow(rnd.x, 5.0) * 0.82 + 0.18;
  float rad = (0.00034 + 0.00095 * mag) * (1.0 + 0.28 * (70.0 / scale));
  float tw = mix(1.0, 0.66 + 0.34 * sin(u_time * (0.6 + rnd.y * 2.6) + rnd.x * 80.0 + off), u_twinkle);
  vec3 tint = mix(u_tint, u_tint2, step(0.72, rnd.y));
  float core;
  float halo;
  if (u_warp > 0.001) {
    vec2 starG = (id + center) / sc;
    vec2 rel = starG - u_warpCenter;
    float l = length(rel) + 1e-4;
    vec2 dirW = rel / l;
    float len = u_warp * (0.012 + 0.10 * l);
    vec2 a = starG - dirW * len;
    vec2 ba = starG - a;
    vec2 pa = uv - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0);
    float dist = length(pa - ba * h);
    float taper = 0.25 + 0.75 * h;
    core = exp(-pow(dist / (rad * (1.0 + 0.25 * (1.0 - h))), 2.0)) * taper;
    halo = exp(-dist / (rad * 2.1)) * 0.06 * taper;
  } else {
    float dUv = length(f - center) / scale;
    core = exp(-pow(dUv / rad, 2.0));
    halo = exp(-dUv / (rad * 2.1)) * 0.07;
  }
  return tint * (core + halo) * (0.38 + 0.8 * mag) * tw * gain * step(1.0 - density, exist);
}
vec3 field(vec2 uv) {
  vec3 c = vec3(0.0);
  c += starLayer(uv + u_parallax * 0.35, 34.0, 0.0, 0.20, 0.0, 1.0);
  c += starLayer(uv + u_parallax * 0.65, 56.0, 1.0, 0.15, 1.7, 0.8);
  c += starLayer(uv + u_parallax * 1.0, 94.0, 2.0, 0.12, 3.1, 0.62);
  vec2 duv = uv + u_parallax * 0.5;
  float band = exp(-pow((duv.y - (0.68 + 0.07 * sin(duv.x * 3.2 + 0.9))) * 3.4, 2.0));
  vec2 did = floor(duv * vec2(420.0, 760.0));
  float n = hash21(did * 1.13);
  float dust = step(0.955, n) * band * 0.10;
  c += (u_tint * 0.55 + u_tint2 * 0.45) * dust * (0.4 + 0.6 * hash21(did + 5.0));
  return c;
}
float cloud(vec2 p) {
  vec2 k = floor(p), a = smoothstep(vec2(0.), vec2(1.), fract(p));
  return mix(mix(hash21(k), hash21(k+vec2(1,0)), a.x),
             mix(hash21(k+vec2(0,1)), hash21(k+1.), a.x), a.y);
}
void main() {
  vec3 col = field(vUv) * (1.0 + u_warp * 0.18);
  // Faint blue airglow along an inclined, slowly travelling dust lane.
  vec2 p = vUv + u_parallax * .35;
  vec2 q = vec2(p.x*u_aspect,p.y)*4. + vec2(-.008*u_time,0.);
  float dust = cloud(q)*.58 + cloud(q*3.2)*.29 + cloud(q*9.3)*.13;
  float d = (p.y - .72 + .39*(p.x-.5) + (dust-.48)*.29);
  float lane = exp(-d*d*32.) * dust;
  vec3 sky = vec3(.011,.024,.06) * (.49 + .7*dust) + vec3(.046,.062,.112)*lane;
  o = vec4(col*u_intensity + sky*sqrt(max(0., u_intensity)), 1.);
}
