#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_src;
uniform vec2 u_point;
uniform float u_aspect;
uniform float u_radius;
uniform vec4 u_color;
void main() {
  vec2 p = (vUv - u_point) * vec2(u_aspect, 1.0);
  float s = exp(-dot(p, p) / max(u_radius, 1e-5));
  o = texture(u_src, vUv) + u_color * s;
}
