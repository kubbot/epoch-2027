#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D u_world;
uniform sampler2D u_view;
uniform vec4 u_lens;     // centre and visible span of the photograph
uniform vec4 u_location; // subject, shoreline, live fireworks, dolly distance
uniform float u_mix;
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

// A little spindrift across the lens. Size, velocity and defocus vary by depth.
float spindrift(vec2 p, float depth) {
  vec2 cell = p * vec2(u_aspect,1.) * (54. - 31.*depth);
  cell += u_time * vec2(3.7+depth*4.,-1.9-depth*2.1);
  vec2 tile = floor(cell);
  vec2 v = fract(cell) - .12 - .76*vec2(hash21(tile),hash21(tile+12.9));
  v.x += .11*sin(u_time*2.7+hash21(tile)*12.);
  v.y += v.x*.35;
  return smoothstep(.83,.998,hash21(tile-8.1))*
    (1.-smoothstep(.015,.075+depth*.095,length(v*vec2(.69,1.5))));
}

// The long exposure stays visible while the next shells climb and burn.
// Work in units of screen height. Drag slows each tip independently and
// gravity bends the trailing embers below the radius of the explosion.
vec3 curtainShell(vec2 q, vec2 centre, float offset, float size, vec3 tint) {
  float t = mod(u_time + offset, 7.5) - 1.15;
  if (t > 4.0) return vec3(0.);
  vec2 d = (q - centre) * vec2(u_aspect, 1.);
  if (t < 0.) {
    float y = -.19*t+.12*t*t;
    vec2 delta = vec2(d.x - y*.065,d.y-y);
    float lift = exp(-260.*length(delta));
    lift += .5*exp(-730.*abs(delta.x)-33.*abs(delta.y))*step(0.,delta.y);
    return tint*lift*1.8;
  }
  float radius = size*(1. - exp(-2.3*t));
  d.y -= .012*t*t;
  float r = length(d);
  if (r > radius + .065) return vec3(0.);
  float theta = (atan(d.y,d.x+.00001)+3.141593)*.159155;
  float light = 1.7*exp(-14.*r-6.7*t);
  for(int i=0;i<3;i++){
    float j = float(i);
    float arc = 71.*theta+.37*j;
    float seed = floor(arc)+offset*41.+j*9.5;
    float tip = radius*(.68+.38*hash21(vec2(seed,1.))-.17*j);
    float angular = fract(arc)-.17-.66*hash21(vec2(seed,2.));
    float dist = length(vec2(.0885*angular*r,max(0.,r-tip)));
    float trail = max(0.,tip-r);
    float glow = exp(-dist*290.)*.24 + exp(-dist*1050.)*1.6;
    float glitter = .42+.58*hash21(vec2(seed,floor(300.*r-3.*t)));
    light += glow*glitter*exp(-trail*(26.+8.*j));
  }
  return light*tint*(1.-smoothstep(.9,3.6,t));
}

vec3 exposeView(vec2 uv, vec3 sky) {
  vec2 screen = vec2(uv.x,1.-uv.y);
  float kind = u_location.x;
  float p = u_location.w;
  vec2 lens = u_lens.xy+(screen-.5)*u_lens.zw;
  if (kind > 1.5) {
    // Parallax at the lip of the crevasse and the near right snowfield.
    float nearRock = smoothstep(.53,1.,lens.y) * smoothstep(.3,.94,lens.x);
    lens += vec2(.024,-.032) * nearRock * (p-.5);
    vec3 rock = texture(u_view,lens).rgb;
    if (kind > 2.5 && lens.y < .0) {
      float height = clamp(-lens.y*5.,0.,1.);
      rock = mix(rock,vec3(.047,.116,.235), height*.84);
    }
    rock = pow(rock, vec3(1.07,1.03,1.00))*vec3(.99,1.03,1.06);
    float sun = smoothstep(.65,1.,p) * (kind-2.);
    float mist = 1. - smoothstep(.0,.65,length((lens-vec2(.36,.055))*vec2(1.55,1.)));
    rock += vec3(.26,.178,.117)*sun*mist*mist;
    rock += vec3(.72,.85,.96)*(.42*spindrift(screen,.14)+.19*spindrift(screen,.89));
    return rock;
  }
  float water = smoothstep(u_location.y,u_location.y+.025,lens.y);
  float wave = sin(lens.y*567. + u_time*2.4 + 3.*sin(lens.x*20.)) +
               .48*sin(lens.y*1173.-u_time*3.9+sin(lens.x*52.));
  lens.x += wave*.0015*water;
  vec3 frame = texture(u_view,lens).rgb;
  float fire = smoothstep(.24,.95,max(frame.r,max(frame.g,frame.b)));
  float air = 1.-smoothstep(.56,.83,screen.y);
  float flicker = sin(18.*lens.x+u_time*2.7)+.55*sin(65.*lens.x-u_time*4.1);
  frame *= .94 + .11*flicker*fire*air + .06*wave*water;
  frame *= vec3(1.04,1.012,1.025);
  if(kind<.5) {
    // Separate the saturated long exposure from the moving shells and
    // let each rise light the city, without painting over the horizon.
    float sweep = .5 + .5*sin(p*7.-lens.x*3.6);
    frame *= 1.-air*(.09+.31*sweep)*(1.-.48*fire);
  } else {
    frame += vec3(.063,.045,.032) * air * u_flash;
  }
  if (u_location.z < 0.) {
    vec2 q = screen;
    if (water>.0) {
      q.y = (u_location.y-u_lens.y)/u_lens.w+.5-(lens.y-u_location.y)*2.6;
      q.x += .013*wave;
    }
    float span = min(1.,u_aspect*1.55);
    vec3 sparks = curtainShell(q,vec2(.47,.50),1.3,span*.212,vec3(1.,.66,.29));
    sparks += curtainShell(q,vec2(.75,.41),5.15,span*.155,vec3(1.,.40,.24));
    sparks += curtainShell(q,vec2(.19,.405),4.56,span*.181,vec3(1.,.83,.58));
    return frame+(1.-frame)*sparks*mix(1.,.24+.11*wave,water);
  }
  vec3 light = clamp((sky-.012)*1.18,0.,1.);
  float amount = u_location.z * (.11+.89*air + water*(.34+.08*wave));
  return frame+(1.-frame)*light*amount;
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

  if (u_mix > .0001) {
    x = mix(x, exposeView(uv,x) * (.69+.31*vig), smoothstep(0.,1.,u_mix));
  }
  float g = hash21(gl_FragCoord.xy + fract(u_time) * 91.7) - 0.5;
  x += g * u_grain;
  float dn = hash21(gl_FragCoord.xy * 1.31 + fract(u_time) * 13.0);
  x += (dn - 0.5) / 255.0;
  o = vec4(clamp(x, 0.0, 1.0), 1.0);
}
