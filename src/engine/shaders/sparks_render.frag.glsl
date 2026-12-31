#version 300 es
precision highp float;
in vec2 vC;
in vec3 vTint;
in float vTemp;
in float vT;
in float vSeed;
in float vStretch;
out vec4 o;
uniform float u_time;
uniform float u_gain;

void main() {
  // vC is measured from the physical head in units of its radius. A fast
  // star gets a longer wake without inflating its core into a white blade.
  float x=vC.x, y=vC.y;
  float along=max(0.,-x)/max(.005,2.*vStretch);
  float core=exp(-6.1*(x*x+y*y));
  float fire=smoothstep(0.,.014,vT);
  float heat=clamp(vTemp,0.,1.);
  float flutter=sin(u_time*(14.+vSeed*33.)+vSeed*97.);
  float glint=pow(max(0.,flutter),6.);
  float life=1.-smoothstep(.68+.13*vSeed,1.,vT);
  float flick=mix(.36+.64*glint,1.,smoothstep(.08,.58,heat));
  float luma=fire*life*(.26+pow(heat,1.14))*(.55+.88*vSeed)*flick;
  vec3 dye=mix(vec3(1.,.19,.022),vTint,smoothstep(.055,.45,heat));
  vec3 hot=mix(dye,vec3(1.,.93,.74),(.22+.5*glint)*smoothstep(.63,.97,heat));
  float wake=exp(-y*y*13.)*(1.-smoothstep(.015,1.,along))*step(x,0.)*smoothstep(0.,1.,vStretch);
  float grain=sin(x*3.1+u_time*31.+vSeed*621.);
  wake*=.86+.14*grain;
  float thin=1./(1.+.085*vStretch);
  float point=core*1.35+.14*exp(-2.*(x*x+y*y));
  vec3 col=hot*point+dye*wake*(.28+.33*thin);
  o=vec4(col*luma*u_gain*.71,1.);
}
