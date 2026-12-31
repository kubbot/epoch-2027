#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aTan;
layout(location = 2) in float aSide;
layout(location = 3) in float aAge;
uniform mat4 u_viewProj;
uniform vec3 u_camPos;
uniform float u_width;
out float vSide;
out float vAge;

void main() {
  vec3 viewDir = normalize(u_camPos - aPos + vec3(1e-5));
  vec3 tan = normalize(aTan + vec3(1e-5));
  vec3 sideDir = normalize(cross(tan, viewDir) + vec3(1e-5));
  float a = clamp(aAge, 0.0, 1.0);
  float w = u_width * (0.10 + 0.90 * pow(a, 0.6));
  vec3 p = aPos + sideDir * aSide * w;
  vSide = aSide;
  vAge = a;
  gl_Position = u_viewProj * vec4(p, 1.0);
}
