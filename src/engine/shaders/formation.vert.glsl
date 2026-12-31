#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
uniform mat4 u_viewProj;
uniform highp sampler2DArray u_shapes;
uniform int u_layerA;
uniform int u_layerB;
uniform float u_mix;
uniform float u_mixSpread;
uniform float u_time;
uniform float u_breath;
uniform float u_spread;
uniform float u_sizeScale;
uniform float u_swirl;
uniform float u_collapse;
uniform float u_projY;
uniform float u_bright;
uniform float u_twinkle;
uniform float u_glintFrac;
uniform vec2 u_viewport;
uniform vec3 u_center;
uniform vec3 u_colA;
uniform vec3 u_colB;

out vec2 vC;
out vec3 vCol;
out float vGlint;

float hash11(float n) {
  return fract(sin(n * 12.9898) * 43758.5453123);
}

void main() {
  int id = gl_InstanceID;
  ivec2 ij = ivec2(id & 255, id >> 8);
  vec4 pa = texelFetch(u_shapes, ivec3(ij, u_layerA), 0);
  vec4 pb = texelFetch(u_shapes, ivec3(ij, u_layerB), 0);
  float h1 = hash11(float(id) * 1.731 + 0.13);
  float h2 = hash11(float(id) * 2.913 + 7.7);
  float h3 = hash11(float(id) * 5.37 + 3.1);
  float env = 1.0 - abs(2.0 * u_mix - 1.0);
  float m = smoothstep(0.0, 1.0, clamp(u_mix + (h1 - 0.5) * u_mixSpread * env, 0.0, 1.0));
  vec3 p = mix(pa.xyz, pb.xyz, m);

  vec3 np = vec3(
    sin(p.y * 1.7 + u_time * 0.6 + h2 * 6.2831),
    sin(p.z * 2.0 + u_time * 0.5 + h3 * 6.2831),
    sin(p.x * 1.8 + u_time * 0.7 + h1 * 6.2831)
  );
  p += np * u_breath * (0.4 + h2);
  p += (vec3(h1, h2, h3) - 0.5) * u_spread;

  vec3 dc = p - u_center;
  float ang = u_swirl * (0.55 + h1 * 0.6);
  float ca = cos(ang), sa = sin(ang);
  dc.xz = mat2(ca, -sa, sa, ca) * dc.xz;
  p = u_center + dc;

  float col = clamp(u_collapse, 0.0, 1.0);
  float suck = 0.002 + 0.012 * h2;
  p = mix(p, u_center + (p - u_center) * suck, col);

  vec4 clip = u_viewProj * vec4(p, 1.0);
  if (clip.w <= 0.05) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vC = vec2(0.0); vCol = vec3(0.0); vGlint = 0.0;
    return;
  }
  vec2 sp = clip.xy / clip.w * 0.5 * u_viewport;
  float pxPerUnit = u_viewport.y * 0.5 * u_projY / clip.w;
  float glint = step(1.0 - u_glintFrac, h3);
  float sizeW = (0.0048 + 0.0044 * h2) * mix(1.0, 2.0, glint);
  float sz = clamp(sizeW * u_sizeScale * pxPerUnit, 0.75, 22.0);
  sp += aCorner * sz * 1.7;
  gl_Position = vec4(sp / (0.5 * u_viewport) * clip.w, clip.z, clip.w);
  vC = aCorner * 1.7;
  float cm = smoothstep(0.12, 0.88, m);
  // Optional shape ink. Signed weights select a pigment and tame dense strokes.
  // Zero keeps the usual morph tint (dust, gifts, portraits, finale).
  float pigment = cm * 0.6 + h2 * 0.4;
  float inkA = pa.w == 0.0 ? pigment : step(0.0, pa.w);
  float inkB = pb.w == 0.0 ? pigment : step(0.0, pb.w);
  float inkGain = mix(pa.w == 0.0 ? 1.0 : abs(pa.w), pb.w == 0.0 ? 1.0 : abs(pb.w), m);
  vec3 colr = mix(u_colA, u_colB, mix(inkA, inkB, m)) * inkGain;
  colr *= 0.55 + 0.8 * h1;
  float tw = 0.80 + 0.20 * sin(u_time * (1.4 + h1 * 2.6) + h2 * 30.0);
  float sparkle = mix(1.0, 0.45 + 0.9 * pow(0.5 + 0.5 * sin(u_time * (3.0 + h3 * 5.0) + h1 * 60.0), 2.0), u_twinkle);
  vCol = colr * u_bright * tw * sparkle * mix(1.0, 0.85, glint) * 0.56;
  vGlint = glint;
}
