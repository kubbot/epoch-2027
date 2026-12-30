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
    float m1 = fbm(vec2(lon * 1.9 + 2.0, lat * 2.6 + 1.0));
    float m2 = fbm(vec2(lon * 4.2 - 1.0, lat * 5.1 + 4.0) + 3.0);
    float maria = smoothstep(0.5, 0.72, m1);
    float albedo = mix(0.8, 0.52, maria) * (0.9 + 0.16 * m2);
    float ndl = dot(n, L);
    float day = smoothstep(-0.06, 0.42, ndl);
    vec3 lit = vec3(0.9, 0.92, 0.96) * albedo * (0.07 + 0.86 * day);
    lit += vec3(0.22, 0.36, 0.72) * u_earthshine * (1.0 - day) * 0.16 * albedo;
    float limb = pow(1.0 - n.z, 3.0);
    lit *= 1.0 - 0.45 * limb;
    float rim = exp(-abs(r - 1.0) * 55.0) * (0.25 + 0.75 * day);
    col = lit * disc * u_intensity + vec3(0.62, 0.76, 1.0) * rim * 0.5 * u_intensity;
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
  o = vec4(col, alpha);
}
