#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_tex;
uniform vec2 u_dir;

void main() {
  vec3 c = texture(u_tex, vUv).rgb * 0.227027;
  c += (texture(u_tex, vUv + u_dir * 1.384615).rgb + texture(u_tex, vUv - u_dir * 1.384615).rgb) * 0.316216;
  c += (texture(u_tex, vUv + u_dir * 3.230769).rgb + texture(u_tex, vUv - u_dir * 3.230769).rgb) * 0.070270;
  o = vec4(c, 1.0);
}
