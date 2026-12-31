#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_tex;
uniform vec2 u_texel;

void main() {
  vec2 t = u_texel;
  vec3 c = 0.25 * (
    texture(u_tex, vUv + vec2(-t.x, -t.y)).rgb +
    texture(u_tex, vUv + vec2(t.x, -t.y)).rgb +
    texture(u_tex, vUv + vec2(-t.x, t.y)).rgb +
    texture(u_tex, vUv + vec2(t.x, t.y)).rgb
  );
  o = vec4(c, 1.0);
}
