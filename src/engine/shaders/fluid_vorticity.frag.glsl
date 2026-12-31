#version 300 es
precision highp float;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
uniform sampler2D u_vel;
uniform sampler2D u_curl;
uniform float u_curlStrength;
uniform float u_dt;
void main() {
  float L = texture(u_curl, vL).x;
  float R = texture(u_curl, vR).x;
  float T = texture(u_curl, vT).x;
  float B = texture(u_curl, vB).x;
  float C = texture(u_curl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 1e-4;
  force *= u_curlStrength * C;
  force.y *= -1.0;
  vec2 vel = texture(u_vel, vUv).xy + force * u_dt;
  o = vec4(vel, 0.0, 1.0);
}
