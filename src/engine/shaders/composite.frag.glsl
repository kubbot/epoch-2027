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
uniform float u_harbour;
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
  vec3 b = texture(u_bloom, uv).rgb + texture(u_bloom2, uv).rgb * 0.4;
  return w + b * u_bloomStrength;
}
vec3 mirrorAt(vec2 uv) {
  vec3 w = texture(u_world, uv).rgb;
  vec3 b = texture(u_bloom, uv).rgb + texture(u_bloom2, uv).rgb * 0.4;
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
    // Short near-field capillary waves break each reflection into glints.
    // A low grazing angle stretches the skyline; the sky still fits below.
    float t = u_time;
    float row = uv.y * 478. / (1. + dn*.57);
    float surge = sin(row * 1.81 - t*1.67 + uv.x*8.);
    float ripple = sin(row*4.7 + sin(uv.x*38.+t*.9)*1.37+t*2.51);
    vec2 g = vec2(uv.x*24.+surge*.48, row*2.8+ripple*.49-t*1.88);
    vec2 id=floor(g), q=smoothstep(vec2(0),vec2(1),fract(g));
    float chop=mix(mix(hash21(id),hash21(id+vec2(1,0)),q.x),
                   mix(hash21(id+vec2(0,1)),hash21(id+1.),q.x),q.y)-.5;
    float wave = .36*surge + .21*ripple + chop*1.45;
    float rough = u_ripple * (.12 + dn);
    float skyY = h + (1.-h)*mix(dn*.93, dn*(.46+.44*dn), u_harbour);
    skyY += rough*(.092*wave + .21*chop);
    vec2 baseUv = vec2(uv.x+rough*(.018*wave+.043*chop)/max(u_aspect,.38),skyY);
    float spread = .004 + dn*.048;
    vec3 refl = vec3(0.);
    for(int i=-2;i<=2;i++) {
      float fi=float(i);
      vec2 sampleUV=baseUv+vec2(.012*wave*fi*rough,fi*spread);
      sampleUV.y=clamp(sampleUV.y,h+.001,.996);
      refl+=mirrorAt(sampleUV)*(.29-.075*abs(fi));
    }
    float glint = .32 + 1.34*smoothstep(-.39,.59,.5*ripple+chop);
    float atten = mix(.36+.56*exp(-dn*5.),1.03-.19*dn,u_harbour);
    col = refl*atten*u_reflect*glint*vec3(.82,.93,1.);
    col += vec3(.006,.019,.043)*u_harbour*(.8+.25*wave);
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
