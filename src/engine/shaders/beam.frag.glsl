#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float u_x;
uniform float u_halfWidth;
uniform float u_head;
uniform float u_tail;
uniform float u_time;
uniform float u_intensity;
uniform float u_aspect;
uniform vec3 u_tint;

void main() {
  float dx = (vUv.x - u_x) * u_aspect;
  float core = exp(-pow(dx / (u_halfWidth * 0.16), 2.0));
  float halo = exp(-abs(dx) / u_halfWidth);
  float y = vUv.y;
  float along = smoothstep(u_tail, u_tail + 0.05, y) * (1.0 - smoothstep(u_head - 0.035, u_head, y));
  float pulse = 0.68 + 0.32 * sin(y * 52.0 - u_time * 3.6) * sin(y * 9.0 + u_time * 1.1);
  float headGlow = exp(-abs(y - u_head) * 85.0) * 1.4;
  float tailFade = exp(-(u_head - y) * 1.6);
  float body = (core * 0.85 + halo * 0.1) * along * (0.35 + 0.65 * tailFade) * pulse;
  vec3 col = u_tint * body + vec3(0.95, 0.99, 1.0) * core * headGlow * 0.22;
  col += u_tint * exp(-abs(dx) * 120.0) * along * 0.08;
  o = vec4(col * u_intensity, 1.0);
}
