#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_vel;
uniform sampler2D u_src;
uniform float u_dt;
uniform float u_dissipation;
void main() {
  vec2 vel = texture(u_vel, vUv).xy;
  vec2 coord = clamp(vUv - u_dt * vel, vec2(0.001), vec2(0.999));
  vec4 res = texture(u_src, coord);
  o = res / (1.0 + u_dissipation * u_dt);
}
