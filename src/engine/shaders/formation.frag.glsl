#version 300 es
precision highp float;
in vec2 vC;
in vec3 vCol;
in float vGlint;
out vec4 o;

void main() {
  float r2 = dot(vC, vC);
  float d = exp(-r2 * 4.2);
  float gl = (exp(-abs(vC.x) * 3.8 - abs(vC.y) * 0.9) + exp(-abs(vC.y) * 3.8 - abs(vC.x) * 0.9)) * vGlint;
  o = vec4(vCol * (d * 0.95 + gl * 0.75), 1.0);
}
