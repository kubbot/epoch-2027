#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_dye;
uniform vec2 u_texel;
uniform float u_gain;
uniform float u_time;
vec3 tap(vec2 off) { return texture(u_dye, vUv + off * u_texel).rgb; }
void main() {
  vec3 d = tap(vec2(0.0)) * 0.25;
  d += (tap(vec2(1.0, 0.0)) + tap(vec2(-1.0, 0.0)) + tap(vec2(0.0, 1.0)) + tap(vec2(0.0, -1.0))) * 0.125;
  d += (tap(vec2(0.72, 0.72)) + tap(vec2(-0.72, 0.72)) + tap(vec2(0.72, -0.72)) + tap(vec2(-0.72, -0.72))) * 0.0625;
  vec3 c = d * u_gain * 1.25;
  c = c / (1.0 + c * 0.55);
  o = vec4(c * 0.86, 1.0);
}
