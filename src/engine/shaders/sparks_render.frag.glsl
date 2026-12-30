#version 300 es
precision highp float;
in vec2 vC;
in vec3 vTint;
in float vTemp;
in float vT;
in float vSeed;
in float vStretch;
out vec4 o;
uniform float u_time;
uniform float u_gain;

void main() {
  float lx = vC.x;
  float ly = vC.y;
  float temp = clamp(vTemp, 0.0, 1.0);
  float r2 = lx * lx * 2.9 + ly * ly * 4.6;
  float core = exp(-r2 * 2.4);
  float tailEnv = smoothstep(-1.0, -0.18, lx) * (1.0 - smoothstep(0.02, 0.86, lx));
  float tail = exp(-ly * ly * 6.8) * tailEnv;
  float tailGain = (0.5 + 0.85 * clamp(vStretch, 0.0, 1.0)) / (1.0 + vStretch * 0.08);
  float glint = (exp(-abs(lx) * 8.5 - abs(ly) * 1.9) + exp(-abs(ly) * 8.5 - abs(lx) * 1.9)) / (1.0 + vStretch * 1.6);
  float glintAmt = smoothstep(0.45, 0.95, temp) * 0.55;

  vec3 ember = vec3(1.0, 0.25, 0.05);
  vec3 base = mix(ember, vTint, smoothstep(0.05, 0.55, temp));
  float lum = 0.22 + 1.02 * pow(temp, 1.35);
  float flick = mix(0.55 + 0.45 * sin(u_time * (22.0 + vSeed * 44.0) + vSeed * 91.0), 1.0, smoothstep(0.12, 0.6, temp));
  float fadeOut = 1.0 - smoothstep(0.70, 1.0, vT);
  float birth = smoothstep(0.0, 0.015, vT);
  float intensity = lum * flick * fadeOut * birth * (0.72 + 0.5 * vSeed) * u_gain;

  float shape = core * 1.55 + tail * tailGain + glint * glintAmt;
  o = vec4(base * intensity * shape * 0.2, 1.0);
}
