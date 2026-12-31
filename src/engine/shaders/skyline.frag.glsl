#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float u_horizon, u_aspect, u_time, u_intensity, u_height, u_dusk, u_letter;
uniform vec3 u_ports[3];  // roof x, roof y, launch energy
uniform vec4 u_bursts[5]; // x, y, attenuated energy, age
uniform vec3 u_hues[5];

const vec3 honey = vec3(1., .56, .18);
const vec3 ice = vec3(.24, .61, 1.);
float sq(float x) { return x*x; }
float hash(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float line(float d, float w) { return 1.-smoothstep(w*.4,w*1.45,abs(d)); }
float bulb(vec2 d, float r) { return exp(-length(d)/r); }

vec3 city, spill;
float cover;
void solid(vec3 c) { city=c; cover=1.; }

// Lit floors are clustered by tenancy. Glass walls face different directions.
vec3 facade(vec2 p, float unit, float seed, float depth) {
  vec2 cell = p / vec2(unit, unit*1.35);
  vec2 id=floor(cell), f=fract(cell);
  float tenant = hash(floor(id/vec2(4,2))+seed);
  float bright = hash(id+seed);
  float on = smoothstep(.56,.75,tenant*.55+bright*.55);
  vec3 colour = mix(ice, honey, smoothstep(.32,.88,hash(vec2(id.y, seed))));
  float pane = line(f.x-.5,.33)*line(f.y-.55,.25);
  return colour * pane * on * (.43+bright*.82) * depth;
}

void district(vec2 p, float n, float base, float height, float depth) {
  float gx=p.x*n, id=floor(gx), f=fract(gx);
  float s=hash(vec2(id,n));
  float h=base+height*sq(s)*(.65+.35*smoothstep(.3,1.8,abs(p.x)));
  if (p.y>h || f<.03 || f>.96) return;
  vec3 front=mix(vec3(.075,.11,.18),vec3(.011,.024,.05),depth);
  front += spill*(.09+.12*p.y);
  if(f<.28) front*=.68;
  front+=facade(p,.018+.015*depth,s*13.,depth);
  front+=mix(ice,honey,s)*line(p.y-h,.012)*step(.73,s)*.38;
  solid(front);
}

// The sail with diagonal steel bracing, a chamfered glass crown, a hotel
// with setback lanterns. Distinct silhouettes even with the lights down.
void landmark(vec2 p, float x, float w, float h, int type) {
  float dx=p.x-x, u=dx/w, t=p.y/h;
  if (abs(u)>1.13 || t>1.19) return;
  float side=1., top=1.;
  vec3 neon=ice;
  if(type==0) {
    top=.88-.115*u;
    side=1.-.11*t;
  } else if(type==1) {
    side=1.-.14*t*t-.43*smoothstep(.84,1.,t);
    neon=vec3(.48,.73,1.);
  } else {
    side=1.-step(.68,t)*.2-step(.8,t)*.18-step(.91,t)*.28;
    neon=honey;
  }
  if (abs(u)<side && t<=top) {
    float edge=line(abs(dx)-w*side,.013);
    float face=step(-.21,u);
    vec3 wall=vec3(.022,.045,.09) * (.63+.58*face);
    wall += spill * (.12+.3*t) * (.24+.76*step(0.,-u*x));
    wall += facade(p,.032,x*12.,.75);
    wall += neon * edge * (.26+.3*t);
    if (type==0) {
      float crossBeam=abs(fract((t+.04)*1.91)*2.-1.);
      wall+=neon*(line((crossBeam-.5)*2.-u,.078)+line((crossBeam-.5)*2.+u,.078))*.54;
      wall+=honey*line(t-top,.012);
    } else if (type==1) {
      float rib = line(fract((u+.06)*3.)-.5,.12);
      wall+=neon*rib*(.09+smoothstep(.80,.98,t)*.66);
      wall+=honey*line(t-.857,.011)*.72;
      wall+=honey*line(t-.974,.019);
    } else {
      wall+=neon*line(fract(t*7.)-.04,.062)*.42;
      wall+=neon*step(.91,t)*.33;
    }
    solid(wall);
  }
  float spire=type==0 ? -.81*w : 0.;
  float peak=type==1 ? h : h+.155;
  if (type!=1 && t>.96 && p.y<peak) city+=ice*line(dx-spire,.006)*.56;
  city+=vec3(1.,.08,.035)*bulb(vec2(dx-spire,p.y-peak),.016)*(.96+.44*sin(3.*u_time+x*13.));
}

void main() {
  vec2 p=(vUv-vec2(.5,u_horizon))*vec2(u_aspect,1.)*u_height;
  if(p.y<0.) { o=vec4(0); return; }
  float y=p.y;
  vec2 q=p*vec2(.91,1.45)-vec2(u_time*.069,u_time*.032);
  float cloud=noise(q)*.56+noise(q*2.39+6.)*.29+noise(q*5.8)*.15;
  float mist=exp(-.56*max(0.,y-.6));
  city = mix(vec3(.095,.083,.16),vec3(.036,.106,.18),u_dusk)*mist*(.33+cloud);
  cover = 0.;
  spill = vec3(0);
  for(int i=0;i<5;i++) {
    vec4 b=u_bursts[i];
    vec2 d=p-b.xy;
    d-=b.w*vec2(.15,.10);
    vec3 light=u_hues[i]*b.z;
    float radius=.66+b.w*.88;
    float v=dot(d,d);
    // Coloured moving smoke + sky fill, and a much wider wash on glass.
    city+=light*((.012+.32*sq(cloud))*exp(-v/(radius*radius))+.031*exp(-v*.18));
    spill+=light*exp(-.36*d.x*d.x-.13*abs(d.y));
  }
  for(int i=0;i<3;i++) {
    vec2 d=p-u_ports[i].xy;
    vec3 flash=honey*u_ports[i].z*exp(-d.x*d.x*2.);
    city+=flash*exp(-abs(d.y)*.98)*(.04+.18*cloud);
    spill+=flash*.71;
  }
  // Keep the docks fixed while the tall skyline recedes for three lines.
  p.y += .51*u_letter*max(0.,y-.56);
  y=p.y;
  if(y<3.95) {
    // Shafts are seen through haze, behind the near towers.
    for(int i=0;i<2;i++) {
      float vx=i==0 ? -1.13 : 1.22;
      float dy=y-(i==0 ? 1.93 : 2.06);
      if(dy>0.) {
        float a=sin(.47*u_time+float(i)*2.37)*.57;
        city+=ice*exp(-sq((p.x-vx-a*dy)/(.023+dy*.12)))*.115*
          (1.-smoothstep(.16,1.85,dy))*(.39+cloud)*(.95-u_dusk*.74);
      }
    }
  }
  if (y<2.6) {
    // Two folded ridges behind the high-rise district.
    float ridge=.94+.53*abs(sin(.84*p.x))+.22*noise(vec2(p.x*3.,8.))+.05*noise(p*17.);
    if(y<ridge) {
      solid(city*.59+vec3(.009,.026,.048));
      city+=honey*step(.967,hash(floor(p*49.)))*.34*step(y,ridge-.14);
    }
    district(p+vec2(.08,0.),9.3,.38,.89,.34);
    landmark(p,-2.22,.144,1.39,2);
    landmark(p,-1.13,.171,1.93,0);
    landmark(p,-.78,.13,1.17,2);
    landmark(p,.61,.116,1.41,0);
    landmark(p,1.22,.205,2.06,1);
    landmark(p,2.14,.137,1.61,2);
    district(p,5.12,.24,.69,.72);
    district(p-vec2(.14,0.),3.7,.14,.29,1.);
    // Promenade observation wheel and its moving cars.
    vec2 w=p-vec2(-.45,.365);
    if (abs(w.x)<.28 && abs(w.y)<.36) {
      float r=length(w), a=atan(w.y,w.x)+u_time*.05;
      city+=mix(ice,honey,.45)*line(r-.22,.011)*(.35+.85*pow(abs(cos(12.*a)),8.));
      city+=ice*(line(sin(12.*a)*r,.005)*step(r,.218)*.18+bulb(w,.017));
      city+=ice*line(abs(w.x)+.4*w.y,.009)*step(w.y,0.)*.42;
    }
    for(int i=0;i<3;i++) {
      vec2 d=p-u_ports[i].xy;
      if (abs(d.x)<.168 && d.y<0.) {
        solid(vec3(.018,.033,.068)+spill*.29+facade(p,.032,float(i),.88));
        city+=honey*line(d.y,.02)*.84;
      }
      city+=honey*bulb(d,.032)*(.8+u_ports[i].z*3.);
    }
    // Quay lights are discrete so each leaves its own broken path in water.
    if(y<.095) {
      solid(vec3(.018,.023,.048)+spill*.17);
      float f=fract(p.x*9.), k=hash(vec2(floor(p.x*9.),3.));
      city+=mix(honey,ice,step(.79,k))*(line(y-.063,.018)*(.13+1.54*line(f-.5,.15))
           + .26*line(y-.014,.009))*(.52+k);
    }
  }
  o=vec4(city,cover)*u_intensity;
}
