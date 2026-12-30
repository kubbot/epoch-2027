#version 300 es
precision highp float;
in vec2 vCorner;
out vec4 o;
uniform sampler2D u_photo;
uniform float u_time;
uniform float u_alpha;
uniform float u_glow;
uniform vec3 u_tint;

void main() {
  vec2 c = vCorner;
  float r = length(c);
  float aa = fwidth(r) * 1.2 + 1e-4;
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  vec2 puv = (c / 0.85) * 0.5 + 0.5;
  puv.y = 1.0 - puv.y;
  vec3 photo = texture(u_photo, clamp(puv, 0.0, 1.0)).rgb;
  float inPhoto = 1.0 - smoothstep(0.85 - aa, 0.85, r);
  photo *= 0.88 + 0.2 * (1.0 - r);
  photo = mix(photo, photo * vec3(1.06, 1.0, 0.93), 0.55);
  float rimT = smoothstep(0.85, 0.89, r) * (1.0 - smoothstep(0.985, 1.0, r));
  float ang = atan(c.y, c.x);
  float sheen = 0.5 + 0.5 * pow(0.5 + 0.5 * sin(ang * 2.0 + u_time * 0.7), 3.0);
  vec3 gold = mix(vec3(0.42, 0.25, 0.08), vec3(1.0, 0.84, 0.52), sheen) * (1.15 + 0.35 * sin(ang * 3.0 - u_time));
  vec3 rgb = photo * inPhoto + gold * rimT * 0.95;
  float alpha = max(inPhoto * disc, rimT * 0.92);
  float halo = exp(-max(0.0, r - 1.0) * 10.0) * (1.0 - disc) * 0.5 * u_glow;
  rgb += gold * halo;
  o = vec4(rgb * u_alpha, alpha * u_alpha);
}
