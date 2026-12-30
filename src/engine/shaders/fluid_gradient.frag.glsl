#version 300 es
precision highp float;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
uniform sampler2D u_pressure;
uniform sampler2D u_vel;
void main() {
  float L = texture(u_pressure, vL).x;
  float R = texture(u_pressure, vR).x;
  float T = texture(u_pressure, vT).x;
  float B = texture(u_pressure, vB).x;
  vec2 vel = texture(u_vel, vUv).xy - 0.5 * vec2(R - L, T - B);
  o = vec4(vel, 0.0, 1.0);
}
