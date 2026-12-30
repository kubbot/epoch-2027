#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_src;
uniform float u_value;
void main() {
  o = texture(u_src, vUv) * u_value;
}
