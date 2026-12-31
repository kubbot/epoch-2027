#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_tex;
uniform float u_gain;
void main() { o = vec4(texture(u_tex, vUv).rgb * u_gain, 1.0); }
