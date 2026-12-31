#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_aspect;
uniform float u_px;
uniform float u_time;
uniform vec3 u_light;
uniform float u_intensity;
uniform float u_earthshine;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(13.1, 7.7); a *= 0.5; }
  return s;
}
// Bounded circles in staggered cells, lit relief is strongest at the terminator.
float crater(vec2 uv, vec2 light) {
  vec2 cell = floor(uv);
  float seed = hash21(cell);
  vec2 d = fract(uv) - 0.5 - 0.24 * (vec2(hash21(cell + 9.0), hash21(cell + 11.0)) - 0.5);
  float r = length(d) / (0.045 + 0.27 * seed * seed);
  float slope = dot(d / max(length(d), 0.001), light);
  float rim = exp(-abs(r - 1.01) * 10.0);
  float bowl = exp(-abs(r - 0.81) * 5.5);
  return (rim * (0.4 + slope) - bowl * slope - 0.15 * (1.0 - smoothstep(0.5, 1.0, r)));
}
void main() {
  vec2 q = (vUv - u_center) * vec2(u_aspect, 1.0) / u_radius;
  float r = length(q);
  float aa = u_px / u_radius * 1.3;
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  vec3 col = vec3(0.0);
  float alpha = disc;
  vec3 L = normalize(u_light);
  if (r < 1.08) {
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - min(r * r, 1.0))));
    float lon = atan(n.x, n.z);
    float lat = asin(clamp(n.y, -1.0, 1.0));
    vec2 terrain = vec2(lon + 0.012 * u_time, lat);
    float basins = fbm(terrain * 2.1 + 11.0);
    float regolith = fbm(terrain * 23.0 + 5.2);
    float maria = smoothstep(0.50, 0.63, basins + 0.11 * (regolith - 0.5));
    float albedo = mix(0.82, 0.31, maria) * (0.50 + 1.05 * regolith);
    float relief = crater(terrain * 5.6, L.xy) + 0.75 * crater(terrain * 14.0 + 0.3, L.xy)
      + 0.53 * crater(terrain * 32.0 + 0.5, L.xy);
    float ndl = dot(n, L) + relief * 0.31 + (regolith - 0.5) * 0.20;
    float day = smoothstep(-0.05, 0.16, ndl);
    vec3 lit = vec3(0.94, 0.94, 1.0) * albedo * day * (0.08 + 0.9 * max(0.0, ndl));
    lit += vec3(0.15, 0.34, 0.86) * u_earthshine * (1.0 - day) * 0.065 * albedo;
    float rim = exp(-abs(r - 1.0) * 88.0) * (0.07 + 0.72 * day);
    col = (lit + vec3(0.49, 0.70, 1.0) * rim) * disc * u_intensity;
    alpha = disc;
  }
  if (r > 1.0) {
    float d = r - 1.0;
    vec2 dq = normalize(q + 1e-5);
    float side = 0.35 + 0.65 * max(dot(dq, normalize(u_light.xy)), 0.0);
    float halo = exp(-d * 6.5) * 0.13 * side + exp(-d * 1.8) * 0.022 * side;
    col = vec3(0.62, 0.76, 1.0) * halo * u_intensity;
    alpha = 0.0;
  }
  o = vec4(col, alpha * smoothstep(0.0, 0.14, u_intensity));
}
