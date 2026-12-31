#version 300 es
precision highp float;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
uniform sampler2D u_vel;
void main() {
  float L = texture(u_vel, vL).y;
  float R = texture(u_vel, vR).y;
  float T = texture(u_vel, vT).x;
  float B = texture(u_vel, vB).x;
  o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}
