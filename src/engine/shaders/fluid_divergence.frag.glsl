#version 300 es
precision highp float;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
uniform sampler2D u_vel;
void main() {
  float L = texture(u_vel, vL).x;
  float R = texture(u_vel, vR).x;
  float T = texture(u_vel, vT).y;
  float B = texture(u_vel, vB).y;
  vec2 C = texture(u_vel, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}
