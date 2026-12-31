#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
uniform mat4 u_viewProj;
uniform sampler2D u_A;
uniform sampler2D u_B;
uniform sampler2D u_A1;
uniform sampler2D u_A2;
uniform sampler2D u_A3;
uniform vec2 u_viewport;
uniform float u_projY;
uniform float u_sizeScale;
uniform float u_stretchScale;
uniform float u_time;
out vec2 vC;
out vec3 vTint;
out float vTemp;
out float vT;
out float vSeed;
out float vStretch;

void main() {
  int id = gl_InstanceID;
  ivec2 ij = ivec2(id & 255, id >> 8);
  vec4 a1 = texelFetch(u_A1, ij, 0);
  vec4 A = texelFetch(u_A, ij, 0);
  float life = a1.x;
  if (life <= 0.0 || A.w >= life || A.w < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vC = vec2(0.0); vTint = vec3(0.0); vTemp = 0.0; vT = 1.0; vSeed = 0.0; vStretch = 0.0;
    return;
  }
  vec4 B = texelFetch(u_B, ij, 0);
  vec4 a2 = texelFetch(u_A2, ij, 0);
  vec4 a3 = texelFetch(u_A3, ij, 0);
  float age = A.w;
  float t = clamp(age / life, 0.0, 1.0);
  float temp = 1.0 - t * a1.y;
  vec3 pos = A.xyz;
  vec3 vel = B.xyz;

  vec4 clip = u_viewProj * vec4(pos, 1.0);
  if (clip.w <= 0.08) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vC = vec2(0.0); vTint = vec3(0.0); vTemp = 0.0; vT = 1.0; vSeed = 0.0; vStretch = 0.0;
    return;
  }
  float pxPerUnit = u_viewport.y * 0.5 * u_projY / clip.w;
  float sizeWorld = a1.z * u_sizeScale * (0.61 + 0.40 * smoothstep(0.0, 0.044, t)) * (1.0 - 0.58 * smoothstep(0.28, 1.0, t));
  float basePx = clamp(sizeWorld * pxPerUnit, 1.15, 42.0);
  float stretchWorld = min(age, a3.w * u_stretchScale * 0.61);
  vec2 sp = clip.xy / clip.w * 0.5 * u_viewport;
  vec2 dirN = vec2(0.0, 1.0);
  float stretchPx = 0.0;
  if (stretchWorld > 0.0001) {
    vec3 tailPos = pos - vel * stretchWorld;
    vec4 clipT = u_viewProj * vec4(tailPos, 1.0);
    if (clipT.w > 0.05) {
      vec2 spT = clipT.xy / clipT.w * 0.5 * u_viewport;
      vec2 d = sp - spT;
      float len = length(d);
      if (len > 0.01) {
        dirN = d / len;
        stretchPx = min(len, basePx * 64.0);
      }
    }
  }
  vec2 perp = vec2(-dirN.y, dirN.x);
  float widthPx = basePx * 2.1;
  vec2 offs = dirN * (aCorner.x * (widthPx * 0.5 + stretchPx * 0.5)) + perp * (aCorner.y * widthPx * 0.5);
  sp += offs - dirN * stretchPx * 0.5;
  gl_Position = vec4(sp / (0.5 * u_viewport) * clip.w, clip.z, clip.w);
  vC = vec2(aCorner.x + (aCorner.x - 1.) * stretchPx / widthPx, aCorner.y);
  vTint = a2.rgb;
  vTemp = temp;
  vT = t;
  vSeed = a1.w;
  vStretch = stretchPx / max(widthPx, 0.001);
}
