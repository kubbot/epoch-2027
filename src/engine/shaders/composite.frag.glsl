#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_world;
uniform sampler2D u_bloom;
uniform sampler2D u_bloom2;
uniform float u_time;
uniform float u_horizon;
uniform float u_exposure;
uniform float u_bloomStrength;
uniform float u_reflect;
uniform float u_ripple;
uniform float u_grain;
uniform float u_vignette;
uniform float u_caWarp;
uniform float u_horizonGlow;
uniform float u_saturation;
uniform float u_flash;
uniform vec3 u_fogColor;
uniform float u_aspect;
uniform vec3 u_flashColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 directAt(vec2 uv) {
  vec2 d = uv - 0.5;
  vec2 off = d * dot(d, d) * u_caWarp;
  vec3 w;
  w.r = texture(u_world, uv + off).r;
  w.g = texture(u_world, uv).g;
  w.b = texture(u_world, uv - off).b;
  vec3 b = texture(u_bloom, uv).rgb + texture(u_bloom2, uv).rgb * 0.56;
  return w + b * u_bloomStrength;
}
vec3 mirrorAt(vec2 uv) {
  vec3 w = texture(u_world, uv).rgb;
  vec3 b = texture(u_bloom, uv).rgb + texture(u_bloom2, uv).rgb * 0.56;
  return w + b * u_bloomStrength;
}

void main() {
  vec2 uv = vUv;
  float h = u_horizon;
  vec3 col;
  if (uv.y >= h) {
    col = directAt(uv);
  } else {
    float d = h - uv.y;
    float dn = clamp(d / max(h, 0.03), 0.0, 1.0);
    float amp = u_ripple * (0.35 + dn * 2.4);
    float wave =
      sin(uv.y * 300.0 - u_time * 1.9 + sin(uv.x * 17.0 + u_time * 0.5) * 1.2) * 0.64 +
      sin(uv.y * 168.0 + u_time * 1.2 + uv.x * 6.0) * 0.36;
    float wave2 = sin(uv.y * 610.0 - u_time * 3.0 + uv.x * 27.0);
    float skyY = h + dn * (1.0 - h) * 0.93;
    vec2 baseUv = vec2(uv.x + (wave * 0.007 + wave2 * 0.0014) * amp / max(u_aspect, 0.3), skyY);
    float spread = (0.004 + dn * 0.06) * (0.5 + u_ripple * 0.7);
    vec3 acc = vec3(0.0);
    float wsum = 0.0;
    for (int i = -2; i <= 2; i++) {
      float fi = float(i);
      float w = exp(-fi * fi * 0.42);
      vec2 su = baseUv + vec2(wave * 0.004 * fi * amp / max(u_aspect, 0.3), fi * spread);
      acc += mirrorAt(su) * w;
      wsum += w;
    }
    vec3 refl = acc / wsum;
    float atten = (0.42 + 0.58 * exp(-dn * 5.0)) * (1.0 - 0.35 * dn);
    col = refl * atten * u_reflect * vec3(0.84, 0.92, 1.08);
    col += u_fogColor * (0.02 * exp(-d * 26.0) + 0.012 * exp(-dn * 5.0));
    col += vec3(0.86, 0.93, 1.0) * (0.05 * exp(-abs(uv.y - h) * 900.0)) * u_horizonGlow;
  }
  col += u_fogColor * exp(-abs(uv.y - h) * 34.0) * 0.030 * u_horizonGlow;

  vec3 x = max(col, 0.0) * u_exposure;
  x += u_flashColor * u_flash;
  x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  float luma = dot(x, vec3(0.2126, 0.7152, 0.0722));
  x = mix(vec3(luma), x, u_saturation);
  x = max(x, 0.0);

  vec2 q = (uv - 0.5) * vec2(1.0, 1.18);
  float vig = 1.0 - u_vignette * smoothstep(0.28, 0.88, length(q));
  x *= vig;

  float g = hash21(gl_FragCoord.xy + fract(u_time) * 91.7) - 0.5;
  x += g * u_grain;
  float dn = hash21(gl_FragCoord.xy * 1.31 + fract(u_time) * 13.0);
  x += (dn - 0.5) / 255.0;
  o = vec4(clamp(x, 0.0, 1.0), 1.0);
}
