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

const float N = 53.0;
const float TAU = 6.28318530718;
const float HALF_PI = 1.57079632679;

float angFromTop(vec2 q) {
  float phi = atan(q.y, q.x);
  return mod(phi + HALF_PI, TAU) / TAU;
}

void main() {
  vec2 d = vUv - u_center;
  vec2 q = vec2(d.x * u_aspect / u_rx, d.y / u_ry);
  float r = length(q);
  if (r > 1.3) { o = vec4(0.0); return; }
  float a = angFromTop(q);
  float p = clamp(u_progress, 0.0, N);
  float fillA = p / N;
  float aa = fwidth(r) * 1.1 + 1e-5;
  float ring = exp(-pow((r - 1.0) / (aa * 1.7), 2.0));
  float litArc = smoothstep(fillA + 0.005, fillA - 0.005, a);
  float halo = exp(-abs(r - 1.0) * 20.0);
  vec3 gold = vec3(1.0, 0.84, 0.62);
  vec3 dimGold = vec3(0.42, 0.35, 0.27);
  vec3 ringCol = mix(dimGold, gold, litArc);
  float ringI = ring * (0.1 + 0.6 * litArc) + halo * (0.05 + 0.24 * litArc);

  float dash = step(0.42, fract(a * 53.0 + 0.08));
  float inner = exp(-pow((r - 0.865) / (aa * 1.3), 2.0)) * 0.11 * dash;
  float inner2 = exp(-pow((r - 0.74) / (aa * 1.1), 2.0)) * 0.05;
  // quarter-year dividers: 4 brighter radial ticks split the ring into 13-week arcs
  float dq = abs(fract(a * 4.0 + 0.5) - 0.5) * 0.25;
  float qseg = exp(-pow(dq / 0.0042, 2.0)) * smoothstep(0.8, 0.86, r) * (1.0 - smoothstep(1.06, 1.1, r));
  float quarter = qseg * (0.42 + 0.3 * smoothstep(fillA + 0.005, fillA - 0.005, a));

  float activeIdx = min(floor(p), N - 1.0);
  float hasActive = step(p, N - 0.5);
  float pf = a * N;
  float base = floor(pf);
  vec3 nodeCol = vec3(0.0);
  float pulse = 0.72 + 0.28 * sin(u_time * 7.0);
  for (int j = -1; j <= 1; j++) {
    float idx = base + float(j);
    float iw = mod(idx, N);
    float an = iw / N;
    float phi = an * TAU - HALF_PI;
    vec2 qn = vec2(cos(phi), sin(phi));
    float dist = length(q - qn);
    int ii = int(iw + 0.5);
    int ci = ((ii % 53) + 53) % 53;
    vec3 col = u_cols[ci];
    float isLit = step(iw - 0.25, activeIdx) ;
    float isActive = step(abs(iw - activeIdx), 0.25) * hasActive;
    float rad = mix(0.042, 0.066, isActive);
    float core = exp(-pow(dist / rad, 2.0) * 1.7);
    float glow = exp(-dist * 15.0) * 0.42;
    float bright = mix(0.32, 1.0, max(isLit, isActive)) * mix(1.0, pulse, isActive);
    nodeCol += col * (core * 1.45 + glow) * bright;
  }

  float activeA = (activeIdx + 0.5) / N;
  vec2 qa = vec2(cos(activeA * TAU - HALF_PI), sin(activeA * TAU - HALF_PI));
  float tl = clamp(dot(q, qa), 0.0, 1.0);
  float hd = length(q - qa * tl);
  float hand = exp(-hd * hd * 1100.0) * 0.2 * smoothstep(0.0, 0.1, tl) * hasActive;
  float coreGlow = exp(-r * r * 10.0) * 0.05;

  vec3 col = ringCol * ringI + gold * (inner + inner2 + quarter) + nodeCol + gold * (hand + coreGlow);
  float edgeFade = 1.0 - smoothstep(1.08, 1.28, r);
  o = vec4(col * u_alpha * edgeFade * u_pulse, 1.0);
}
