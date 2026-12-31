#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
uniform mat4 u_viewProj;
uniform vec3 u_center;
uniform float u_size;
out vec2 vC;
void main() {
  vec3 p = u_center + vec3(aCorner.x, aCorner.y, 0.0) * u_size;
  vC = aCorner;
  gl_Position = u_viewProj * vec4(p, 1.0);
}
