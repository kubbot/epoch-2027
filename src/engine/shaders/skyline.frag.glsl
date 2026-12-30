#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float u_horizon;
uniform float u_aspect;
uniform float u_time;
uniform float u_intensity;

float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec3 winColor(vec2 wid, float seed) {
  vec3 warm = vec3(1.0, 0.7, 0.34);
  vec3 cool = vec3(0.78, 0.88, 1.0);
  return mix(warm, cool, step(0.86, h21(wid + seed)));
}

// A stepped harbour tower; nx is normalised screen x, cx centre, w half-width (nx units)
void tower(float nx, float y, float cx, float w, float h, float seed, inout float mask, inout vec3 lights) {
  float dx = abs(nx - cx);
  float t = clamp(y / h, 0.0, 1.0);
  float bw = w * (1.0 - 0.26 * smoothstep(0.36, 0.42, t) - 0.26 * smoothstep(0.66, 0.72, t) - 0.24 * smoothstep(0.88, 0.92, t));
  float body = (1.0 - smoothstep(bw - 0.0025, bw + 0.0025, dx)) * step(y, h);
  // crown flare
  float crown = (1.0 - smoothstep(0.0, 0.0038, abs(y - h))) * (1.0 - smoothstep(w * 0.34, w * 0.42, dx));
  // mast + spire
  float mastW = w * 0.16;
  float mast = (1.0 - smoothstep(mastW * 0.75, mastW, dx)) * step(h, y) * step(y, h + 0.032);
  mask = max(mask, max(body, max(crown, mast)));
  // window grid limited to tower footprint
  vec2 wuv = vec2((nx - cx) * 150.0, y * 300.0);
  vec2 wid = floor(wuv);
  vec2 wf = fract(wuv);
  float lit = step(0.76, h21(wid + seed * 13.7));
  float win = step(0.24, wf.x) * step(wf.x, 0.66) * step(0.25, wf.y) * step(wf.y, 0.66) * lit;
  float tw = 0.72 + 0.28 * sin(u_time * (0.6 + h21(wid + 3.0) * 1.5) + h21(wid + 2.0) * 30.0);
  lights += winColor(wid, seed) * win * body * tw * 0.56;
  // vertical facade light strips on the upper tiers
  float strip = (1.0 - smoothstep(0.0, 0.0016, abs(dx - bw * 0.97))) * smoothstep(0.32, 0.6, t) * step(y, h);
  lights += vec3(0.72, 0.86, 1.0) * strip * 0.34;
  // crown lights (small row of warm lights) + red beacon
  float crownWin = step(0.5, h21(floor(vec2((nx - cx) * 36.0, 0.0)) + seed)) * crown;
  lights += vec3(1.0, 0.82, 0.56) * crownWin * 0.58;
  float by = y - (h + 0.032);
  float beacon = exp(-(dx * dx + by * by) * 22000.0);
  lights += vec3(1.0, 0.5, 0.32) * beacon * (0.65 + 0.35 * sin(u_time * 2.1 + seed)) * 1.2;
}

// Slow-swaying rooftop searchlight cone (Victoria Harbour light show)
void roofBeam(float nx, float y, float ox, float oy, float baseAng, float sway, float speed, float phase, float len, inout vec3 lights) {
  vec2 q = vec2((nx - ox) * u_aspect, y - oy);
  float ang = atan(q.x, q.y);
  float a = baseAng + sway * sin(u_time * speed + phase);
  float d = ang - a;
  float cone = exp(-d * d * 190.0) * smoothstep(0.0, 0.014, q.y) * (1.0 - smoothstep(len * 0.55, len, length(q)));
  lights += vec3(0.62, 0.78, 1.0) * cone * 0.3;
}

void main() {
  float y = vUv.y - u_horizon;
  if (y < -0.002 || y > 0.28) { o = vec4(0.0); return; }
  float nx = vUv.x;
  float mask = 0.0;
  vec3 lights = vec3(0.0);

  // three depth layers of low-rise / mid-rise blocks
  for (int L = 0; L < 3; L++) {
    float scale = L == 0 ? 56.0 : (L == 1 ? 31.0 : 18.0);
    float seed = L == 0 ? 3.1 : (L == 1 ? 11.7 : 23.9);
    float baseH = L == 0 ? 0.012 : (L == 1 ? 0.018 : 0.009);
    float rangeH = L == 0 ? 0.038 : (L == 1 ? 0.064 : 0.03);
    float gx = nx * scale + float(L) * 5.3;
    float id = floor(gx);
    float f = fract(gx);
    float r = h21(vec2(id * 1.31, seed));
    float r2 = h21(vec2(id * 2.17 + 5.0, seed + 2.0));
    float gap = step(0.08, r2);
    float h = baseH + r * rangeH + step(0.9, r2) * 0.02;
    float inside = gap * step(0.06, f) * step(f, 0.94);
    float body = step(y, h) * inside;
    float m = body * (L == 0 ? 0.8 : 1.0);
    mask = max(mask, m);
    if (L < 2) {
      vec2 wuv = vec2(gx * (L == 0 ? 3.2 : 4.4), y * 240.0);
      vec2 wid = floor(wuv);
      vec2 wf = fract(wuv);
      float lit = step(L == 0 ? 0.84 : 0.78, h21(wid + seed * 7.0 + 0.37));
      float win = step(0.26, wf.x) * step(wf.x, 0.68) * step(0.3, wf.y) * step(wf.y, 0.7) * lit;
      float tw = 0.68 + 0.32 * sin(u_time * (0.5 + h21(wid + 9.0) * 1.6) + h21(wid + 2.0) * 30.0);
      lights += winColor(wid, seed) * win * body * inside * tw * (L == 0 ? 0.3 : 0.55);
    }
  }

  // asymmetric signature towers, stepped setbacks and a tall central-right landmark
  tower(nx, y, 0.055, 0.038, 0.096, 9.3, mask, lights);
  tower(nx, y, 0.125, 0.028, 0.074, 1.9, mask, lights);
  tower(nx, y, 0.185, 0.050, 0.154, 3.7, mask, lights);
  tower(nx, y, 0.305, 0.036, 0.108, 4.9, mask, lights);
  tower(nx, y, 0.43, 0.034, 0.122, 6.4, mask, lights);
  tower(nx, y, 0.51, 0.026, 0.07, 7.4, mask, lights);
  tower(nx, y, 0.575, 0.046, 0.078, 2.3, mask, lights);
  tower(nx, y, 0.69, 0.074, 0.212, 8.1, mask, lights);
  tower(nx, y, 0.79, 0.03, 0.086, 7.7, mask, lights);
  tower(nx, y, 0.862, 0.042, 0.134, 5.2, mask, lights);

  // rooftop searchlights sweeping over the harbour
  roofBeam(nx, y, 0.69, 0.212, 0.34, 0.24, 0.42, 0.0, 0.30, lights);
  roofBeam(nx, y, 0.69, 0.212, -0.30, 0.22, 0.36, 1.7, 0.28, lights);
  roofBeam(nx, y, 0.185, 0.154, 0.26, 0.20, 0.31, 3.1, 0.24, lights);

  // warm promenade line and scattered pier lights along the waterline
  float prome = exp(-abs(y - 0.003) * 165.0) * (0.82 + 0.18 * sin(nx * 95.0 + u_time * 0.3));
  lights += vec3(1.0, 0.72, 0.42) * prome * 0.58;
  lights += vec3(1.0, 0.68, 0.38) * exp(-abs(y - 0.0085) * 70.0) * 0.1;
  vec2 pid = floor(vec2(nx * 64.0, 0.0));
  float pl = step(0.58, h21(pid + 7.0)) * exp(-abs(y - 0.0065) * 280.0);
  lights += vec3(1.0, 0.78, 0.5) * pl * 0.72;

  vec3 bodyCol = vec3(0.004, 0.006, 0.011) + vec3(0.020, 0.016, 0.011) * exp(-max(y, 0.0) * 36.0);
  float hFade = 1.0 - smoothstep(0.0, 0.004, -y);
  vec3 col = bodyCol * mask + lights * 0.85;
  float alpha = clamp(mask * hFade, 0.0, 1.0);
  float k = clamp(u_intensity, 0.0, 1.0);
  o = vec4(col * k, alpha * k);
}
