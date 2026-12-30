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

float angLobe(float th, float lr, float t) {
  float s = 0.0;
  s += pow(max(0.0, sin(th * 3.0 + 1.25 + 0.55 * sin(lr * 2.1 + t * 0.25))), 5.0);
  s += 0.75 * pow(max(0.0, sin(th * 5.0 - 2.1 + 0.65 * sin(lr * 1.7 - t * 0.2))), 9.0);
  s += 0.55 * pow(max(0.0, sin(th * 9.0 + 0.4 + 1.0 * sin(lr * 2.9 + t * 0.35))), 15.0);
  s += 0.35 * pow(max(0.0, sin(th * 14.0 + 2.7 + 0.8 * sin(lr * 4.0 - t * 0.3))), 22.0);
  return s;
}
void main() {
  vec2 q = (vUv - u_center) * vec2(u_aspect, 1.0) / u_radius;
  float r = length(q);
  float aa = u_px / u_radius * 1.6;
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  float rn = max(r - 1.0, 0.0);
  float th = atan(q.y, q.x);
  float lr = log(1.0 + rn * 3.2);
  vec3 col = vec3(0.0);
  if (r > 1.0 - aa * 2.0) {
    float c1 = angLobe(th, lr, u_time);
    float c2 = angLobe(th + 0.16 * sin(lr * 3.7 + 1.0), lr * 1.55, u_time * 1.25 + 2.0);
    float wisps = c1 * 0.9 + c2 * 0.38;
    float falloff = pow(1.0 / (1.0 + rn * 1.85), 2.15);
    float soft = smoothstep(0.0, 0.02, rn + 0.015);
    float streamers = wisps * falloff * soft;
    float ring = exp(-rn * 19.0) * 0.74;
    float haze = exp(-rn * 1.35) * 0.055;
    float corona = (streamers * 1.02 + ring + haze) * u_corona;

    // lens-like bright diamond bead
    float a0 = -0.58;
    float dth = atan(sin(th - a0), cos(th - a0));
    float diamond = exp(-pow(dth * 5.0, 2.0)) * exp(-rn * 3.2) * (0.55 + 0.45 * exp(-rn * 36.0));
    corona += diamond * 1.35 * u_diamond;

    // chromosphere prominences
    float prom = pow(max(0.0, sin(th * 6.0 + 0.8 + 0.4 * sin(u_time * 0.3))), 26.0) * exp(-rn * 20.0);
    float prom2 = pow(max(0.0, sin(th * 3.0 - 1.9)), 38.0) * exp(-rn * 14.0);

    vec3 cOuter = vec3(0.83, 0.90, 1.0);
    vec3 cMid = vec3(1.0, 0.84, 0.58);
    vec3 cCore = vec3(1.0, 0.97, 0.9);
    vec3 tint = mix(cMid, vec3(0.80, 0.90, 1.0), u_tintShift);
    vec3 cor = mix(cOuter, cMid, smoothstep(0.28, 0.02, rn));
    cor = mix(cor, cCore, exp(-rn * 14.0));
    cor = mix(cor, tint, smoothstep(0.02, 0.25, rn) * 0.35);
    col += cor * corona * (1.0 - disc);
    col += vec3(1.0, 0.36, 0.22) * (prom * 0.5 + prom2 * 0.32) * u_corona * (1.0 - disc);
    col += vec3(1.0, 0.97, 0.9) * diamond * exp(-rn * 30.0) * 0.95 * u_diamond * (1.0 - disc);
  }
  o = vec4(col, disc);
}
