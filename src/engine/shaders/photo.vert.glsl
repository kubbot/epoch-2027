#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
uniform mat4 u_viewProj;
uniform vec3 u_center;
uniform float u_size;
uniform float u_pulse;
out vec2 vCorner;
void main() {
  vec3 p = u_center + vec3(aCorner.x, aCorner.y, 0.0) * u_size * (1.0 + 0.03 * u_pulse);
  vCorner = aCorner;
  gl_Position = u_viewProj * vec4(p, 1.0);
}
