#version 300 es
precision highp float;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
uniform sampler2D u_A;
uniform sampler2D u_B;
uniform sampler2D u_A1;
uniform sampler2D u_A2;
uniform sampler2D u_A3;
uniform float u_dt;
uniform float u_time;
uniform float u_curl;
uniform vec3 u_gravity;
uniform vec3 u_wind;
uniform vec3 u_attractor;
uniform float u_attractorAmt;
uniform vec4 u_vortex;
uniform vec4 u_sink;

void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  vec4 A = texelFetch(u_A, ij, 0);
  vec4 a1 = texelFetch(u_A1, ij, 0);
  float life = a1.x;
  if (life <= 0.0 || A.w >= life || A.w < 0.0) {
    oA = vec4(A.xyz, life + 100.0);
    oB = vec4(0.0);
    return;
  }
  vec4 B = texelFetch(u_B, ij, 0);
  vec4 a2 = texelFetch(u_A2, ij, 0);
  vec4 a3 = texelFetch(u_A3, ij, 0);
  vec3 p = A.xyz;
  vec3 v = B.xyz;
  float seed = a1.w;
  float t = u_time;

  float k1 = 1.6;
  float k2 = 3.85;
  vec3 c1 = -cos(vec3(k1 * p.z, k1 * p.x, k1 * p.y) + vec3(t * 0.55 + seed * 5.1, t * 0.47 + seed * 11.3, t * 0.39 + seed * 2.7));
  vec3 c2 = -cos(vec3(k2 * p.y, k2 * p.z, k2 * p.x) + vec3(t * 0.9 + seed * 17.0, t * 0.81 + seed * 7.0, t * 1.1 + seed * 23.0));
  vec3 curl = (c1 * 0.72 + c2 * 0.34) * u_curl * a2.w;
  vec3 F = u_gravity * a3.y + curl + u_wind * (0.35 + a2.w);
  F.y += a3.z;

  vec3 rel = p - u_vortex.xyz;
  float rl = length(rel.xz) + 0.42;
  vec3 tang = vec3(-rel.z, 0.0, rel.x) / rl;
  F += tang * u_vortex.w * (1.9 / (0.55 + rl * 0.42));

  vec3 rs = p - u_sink.xyz;
  float sl = length(rs) + 0.12;
  F -= (rs / sl) * u_sink.w / (0.32 + sl * sl);

  vec3 da = u_attractor - p;
  float dl = length(da) + 0.18;
  F += (da / dl) * u_attractorAmt / (0.3 + dl * dl);

  float drag = a3.x + 0.05 * length(v);
  v += F * u_dt;
  v *= exp(-drag * u_dt);
  p += v * u_dt;
  float age = A.w + u_dt;
  if (p.y < 0.018 || age >= life) {
    age = life + 100.0;
  }
  oA = vec4(p, age);
  oB = vec4(v, 0.0);
}
