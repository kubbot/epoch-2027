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
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.07 + vec2(9.2, 3.1); a *= 0.5; }
  return s;
}
void main() {
  vec2 q = (vUv - u_center) * vec2(u_aspect, 1.0) / u_radius;
  float r = length(q);
  float aa = u_px / u_radius * 1.4;
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  vec3 L = normalize(u_light);
  vec3 col = vec3(0.0);
  if (r < 1.08) {
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - min(r * r, 1.0))));
    float lon = atan(n.x, n.z);
    float lat = asin(clamp(n.y, -1.0, 1.0));
    vec2 uv = vec2(lon * 1.3, lat * 2.1);
    float land = smoothstep(0.53, 0.62, fbm(uv * 1.6 + 4.0));
    float cloud = smoothstep(0.52, 0.74, fbm(uv * 2.6 + vec2(u_time * 0.012, 1.0)));
    float ndl = dot(n, L);
    float day = smoothstep(-0.12, 0.45, ndl);
    vec3 ocean = mix(vec3(0.015, 0.07, 0.24), vec3(0.04, 0.22, 0.52), fbm(uv * 3.0 + 8.0));
    vec3 ground = mix(vec3(0.14, 0.22, 0.10), vec3(0.34, 0.29, 0.18), fbm(uv * 5.0));
    vec3 surf = mix(ocean, ground, land);
    vec3 c = mix(surf, vec3(0.95, 0.97, 1.0), cloud * 0.85) * (0.05 + 1.15 * day);
    float rim = pow(1.0 - n.z, 2.6) * (0.25 + 0.9 * day);
    c += vec3(0.25, 0.55, 1.0) * rim * 0.9;
    col = c * disc * u_intensity;
    float atmo = exp(-abs(r - 1.0) * 42.0) * 0.45 * (0.25 + 0.75 * max(dot(normalize(q + 1e-5), normalize(u_light.xy)), 0.0));
    if (r > 1.0) col += vec3(0.3, 0.6, 1.0) * atmo * u_intensity;
  }
  float d = max(r - 1.0, 0.0);
  vec2 dq = normalize(q + 1e-5);
  float side = 0.25 + 0.75 * max(dot(dq, normalize(u_light.xy + 1e-4)), 0.0);
  vec3 halo = vec3(0.25, 0.55, 1.0) * (exp(-d * 5.5) * 0.42 + exp(-d * 1.6) * 0.07) * side * u_intensity * step(1.0, r);
  o = vec4(col + halo, disc);
}
