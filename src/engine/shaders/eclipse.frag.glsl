#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_aspect;
uniform float u_px;
uniform float u_time;
uniform float u_corona;
uniform float u_diamond;
uniform float u_tintShift;

// Projected angular widths tighten with altitude, like magnetic streamers.
float plume(vec2 dir, vec2 axis, float width, float altitude) {
  vec2 offset = dir - axis;
  return exp(-dot(offset, offset) * width * (1.0 + 1.8 * altitude));
}

void main() {
  vec2 q = (vUv - u_center) * vec2(u_aspect, 1.0) / u_radius;
  float r = length(q);
  float aa = u_px / u_radius;
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  if (r < 1.0 - aa || r > 4.5) {
    o = vec4(0.0, 0.0, 0.0, disc * smoothstep(0.0, 0.15, u_corona));
    return;
  }

  float h = max(0.0, r - 1.0);
  vec2 n = q / r;
  float a = atan(n.y, n.x);
  float t = u_time - 66.0;
  float bend = (1.0 - exp(-2.0 * h)) * (0.08 * sin(3.0 * a - 0.04 * t) + 0.06 * sin(7.0 * a + 1.3));
  float b = a + bend;
  vec2 v = vec2(cos(b), sin(b));
  float corona = plume(v, vec2(0.892, 0.452), 5.0, h)
    + 0.72 * plume(v, vec2(-0.88, -0.475), 7.0, h)
    + 0.40 * plume(v, vec2(-0.535, 0.845), 14.0, h)
    + 0.23 * plume(v, vec2(0.123, -0.992), 19.0, h);
  // Integer angular frequencies keep the seam at ±π continuous.
  float fiber = 0.55 + 0.20 * sin(37.0 * b + 1.8 * sin(11.0 * b - 0.12 * t))
    + 0.14 * sin(91.0 * b + 1.1 * sin(21.0 * b + h)) + 0.11 * sin(169.0 * b + t * 0.24);
  float light = (0.037 + 0.43 * corona) * (0.21 + 1.65 * fiber * fiber) * exp(-2.1 * h);
  vec3 outer = mix(vec3(0.33, 0.49, 1.0), vec3(0.82, 0.89, 1.0), u_tintShift);
  vec3 col = outer * (light + 0.035 * exp(-3.1 * h));
  // Pearly inner corona, thin chromosphere, and two local prominences.
  float base = exp(-h * 10.5) * (0.25 + 0.55 * corona + 0.12 * fiber);
  col += vec3(1.0, 0.77, 0.52) * base;
  col += vec3(1.0, 0.88, 0.72) * exp(-h * 95.0) * (1.1 + 0.72 * sin(a * 3.0 + 1.9));
  float prom = plume(n, vec2(-0.982, 0.188), 51.0, h) + plume(n, vec2(0.6, -0.8), 60.0, h);
  col += vec3(1.0, 0.12, 0.045) * prom * exp(-abs(h - prom * 0.067) * 75.0) * 1.5;

  // Two contacts on opposite limbs. A narrow fan of beads breaks up the rim.
  float theta = (t < 3.0 ? 0.47 : 3.64) - 0.11 * (t < 3.0 ? t : t - 7.9);
  vec2 d = q - vec2(cos(theta), sin(theta)) * 1.016;
  float dist = length(d);
  float beads = pow(0.5 + 0.5 * cos(81.0 * (a - theta)), 3.0);
  float flare = 6.0 * exp(-dist * 22.0) + 0.64 * exp(-dist * 4.5)
    + exp(-abs(d.x) * 5.0 - abs(d.y) * 110.0) + 0.45 * exp(-abs(d.y) * 9.0 - abs(d.x) * 90.0)
    + 4.0 * beads * exp(-h * 68.0 - dist * 6.0);
  col += vec3(1.0, 0.85, 0.64) * flare * u_diamond;
  o = vec4(col * u_corona * (1.0 - disc), disc * smoothstep(0.0, 0.15, u_corona));
}
