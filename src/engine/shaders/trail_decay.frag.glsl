#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_prev;
uniform vec2 u_texel;
uniform vec2 u_drift;
uniform float u_decay;
uniform float u_soft;

void main() {
  vec2 uv = vUv - u_drift;
  vec3 c = texture(u_prev, uv).rgb;
  vec2 t = u_texel * 1.04;
  vec3 b = 0.25 * (
    texture(u_prev, uv + vec2(t.x, t.y)).rgb +
    texture(u_prev, uv + vec2(-t.x, t.y)).rgb +
    texture(u_prev, uv + vec2(t.x, -t.y)).rgb +
    texture(u_prev, uv + vec2(-t.x, -t.y)).rgb
  );
  vec3 res = mix(c, b, u_soft) * u_decay;
  res = res / (1.0 + max(res.r,max(res.g,res.b)) * 0.14);
  o = vec4(res, 1.0);
}
