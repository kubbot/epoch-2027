#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_tex;
uniform vec2 u_texel;
uniform float u_threshold;
uniform float u_knee;

vec3 tap(vec2 off) { return texture(u_tex, vUv + off * u_texel).rgb; }

void main() {
  vec3 c = 0.25 * (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0)));
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - u_threshold + u_knee, 0.0, 2.0 * u_knee);
  soft = soft * soft / (4.0 * u_knee + 1e-4);
  float contrib = max(soft, br - u_threshold) / max(br, 1e-4);
  // keep a touch of low-level luminance so blur has body
  o = vec4(c * (contrib + 0.015), 1.0);
}
