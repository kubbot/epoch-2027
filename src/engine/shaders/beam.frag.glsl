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
  float y = vUv.y;
  float w = u_halfWidth;
  float along = smoothstep(u_tail - 0.01, u_tail + 0.01, y) * (1.0 - smoothstep(u_head - 0.012, u_head + 0.003, y));
  float dy = u_head - y;
  float core = exp(-abs(dx) / (w * 0.15));
  float scan = fract((u_time - 82.6) * 0.48);
  float pulse = exp(-abs(y - mix(u_tail, u_head, scan)) * 92.0) * sin(scan * 3.14159);
  vec3 col = u_tint * (0.38 + 0.56 * pulse + 0.43 * exp(-abs(dy) * 9.0))
    * (core + 0.18 * exp(-abs(dx) / w)) * along;
  col += vec3(1.0, 0.89, 0.68) * exp(-length(vec2(dx, dy)) * 130.0) * 1.6;
  col += u_tint * exp(-abs(dx) * 40.0 - abs(dy) * 290.0) * 0.78;
  o = vec4(col * u_intensity, 1.0);
}
