#version 300 es
precision highp float;
in float vSide;
in float vAge;
out vec4 o;
uniform vec3 u_tint;
uniform float u_alpha;
uniform float u_time;
uniform float u_heat;
uniform float u_seed;

void main() {
  float core = exp(-vSide * vSide * 5.0);
  float edge = pow(max(0.0, 1.0 - abs(vSide)), 1.6);
  float age = clamp(vAge, 0.0, 1.0);
  float shimmer = 0.82 + 0.18 * sin(age * 64.0 - u_time * 6.0 + u_seed * 21.0);
  vec3 hot = vec3(1.0, 0.94, 0.84);
  vec3 ember = vec3(1.0, 0.27, 0.06);
  vec3 col = mix(ember, u_tint, smoothstep(0.04, 0.5, age));
  col = mix(col, hot, smoothstep(0.7, 1.0, age) * 0.7 * u_heat);
  float a = (core * 0.95 + edge * 0.32) * pow(age, 1.35) * shimmer * u_alpha;
  o = vec4(col * a * 1.9, 1.0);
}
