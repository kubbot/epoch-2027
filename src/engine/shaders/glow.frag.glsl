#version 300 es
precision highp float;
in vec2 vC;
out vec4 o;
uniform vec3 u_color;
uniform float u_alpha;
uniform float u_rays;
void main() {
  float r = length(vC);
  float core = exp(-r * r * 16.0);
  float halo = exp(-r * 3.9) * 0.34;
  float rays = (exp(-abs(vC.x) * 16.0 - abs(vC.y) * 2.2) + exp(-abs(vC.y) * 16.0 - abs(vC.x) * 2.2)) * 0.3 * u_rays;
  o = vec4(u_color * (core * 1.7 + halo + rays) * u_alpha, 1.0);
}
