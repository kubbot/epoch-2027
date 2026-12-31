import { ShaderProgram } from './gl';
import fsVert from './shaders/fs.vert.glsl?raw';
import frag from './shaders/year_dial.frag.glsl?raw';

export interface DialDrawState {
  progress: number;
  alpha: number;
  center: [number, number];
  rxWorld: number;
  ryWorld: number;
  colors: Float32Array;
  pulse: number;
  cover?: boolean;
  gather?: number;
  lightDay?: number;
}

export class YearDialRenderer {
  private prog: ShaderProgram;
  private motes: ShaderProgram;
  private readonly born = performance.now();
  private noise: WebGLTexture;
  private readonly motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  constructor(private gl: WebGL2RenderingContext, private fsVao: WebGLVertexArrayObject) {
    this.prog = new ShaderProgram(gl, fsVert, frag, 'year-dial');
    this.motes = new ShaderProgram(gl, dustVert, dustFrag, 'orbit-dust');
    // One small, repeatable noise tile for both the plasma and the disc.
    // Filtering it in hardware avoids a stack of hashes per pixel on phones.
    const bytes = new Uint8Array(256 * 256 * 4);
    let state = 2027;
    for (let i = 0; i < bytes.length; i++) {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      bytes[i] = state >>> 24;
    }
    this.noise = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  render(centerUv: [number, number], rxUv: number, ryUv: number, aspect: number, time: number, s: DialDrawState) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use();
    this.prog.f('u_aspect', aspect);
    this.prog.tex('u_noise', 0, this.noise);
    const t = s.cover ? (this.motion.matches ? 0 : (performance.now() - this.born) / 1000) : time;
    this.prog.f('u_time', t);
    this.prog.f('u_progress', s.progress);
    this.prog.f('u_alpha', s.alpha);
    this.prog.f('u_pulse', s.pulse);
    this.prog.f('u_cover', s.cover ? 1 : 0);
    this.prog.f('u_gather', s.gather ?? 0);
    this.prog.f('u_ruler', s.lightDay ?? -1);
    this.prog.v2('u_center', centerUv[0], centerUv[1]);
    this.prog.f('u_rx', rxUv);
    this.prog.f('u_ry', ryUv);
    const orbit = .353 + .039 * Math.sin(t * .19);
    const pitch = .255 + .036 * Math.cos(t * .28);
    const c = Math.cos(orbit), sn = Math.sin(orbit);
    this.prog.v3('u_plane', c, sn, pitch);
    if (!s.cover) {
      const i = Math.min(52, Math.floor(s.progress)) * 3;
      const j = (i + 3) % s.colors.length;
      const w = Math.min(1, s.progress - i / 3);
      const colors = s.colors;
      this.prog.v3('u_week', colors[i] + (colors[j] - colors[i]) * w,
        colors[i+1] + (colors[j+1] - colors[i+1]) * w,
        colors[i+2] + (colors[j+2] - colors[i+2]) * w);
    }
    gl.bindVertexArray(this.fsVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (s.cover) {
      gl.blendFunc(gl.ONE, gl.ONE);
      this.motes.use()
        .f('u_time', t)
        .v3('u_plane', c, sn, pitch)
        .v2('u_center', centerUv[0], centerUv[1])
        .v2('u_scale', rxUv / aspect, rxUv)
        .f('u_pixels', gl.drawingBufferHeight * rxUv)
        .f('u_alpha', s.alpha);
      gl.drawArrays(gl.POINTS, 0, 12000);
    }
    gl.bindVertexArray(null);
  }
}

// The smallest grains live just above and below the continuous disc.
// Reconstruct their orbital elements from their IDs without CPU uploads.
const dustVert = `#version 300 es
precision highp float;
uniform float u_time;
uniform vec3 u_plane;
uniform vec2 u_center;
uniform vec2 u_scale;
uniform float u_pixels;
uniform float u_alpha;
out vec3 tint;
vec3 random3(float id) {
  vec3 h = fract(vec3(id)*vec3(.1031,.11369,.13787));
  h += dot(h, h.yxz + 33.33);
  return fract((h.xxy+h.yzz)*h.zyx);
}
void main() {
  vec3 s = random3(float(gl_VertexID)+1.);
  vec3 b = random3(float(gl_VertexID)+16001.);
  float r = .73 + 1.63*s.x;
  float a = 6.2831853*s.y - u_time*.425/(r*sqrt(r));
  float z = r * sin(a);
  float scatter = 2.*s.z-1.;
  float height = scatter*scatter*scatter*(.07+.23*b.x) * r;
  vec2 p = vec2(r*cos(a), u_plane.z*z + height)/(1.+.124*z);
  p = mat2(u_plane.x, u_plane.y, -u_plane.y, u_plane.x)*p;
  gl_Position = vec4((p*u_scale+u_center)*2.-1.,0.,1.);
  float heat = pow(b.y,12.);
  float radius = (.008+.014*heat) * u_pixels/(1.+.19*z);
  gl_PointSize = max(2.,radius);
  float fade = 1.-smoothstep(1.94,2.36,r);
  if (z > 0.) fade *= smoothstep(.55,.565,length(p));
  fade *= 1.-smoothstep(1.,1.31,abs(p.y));
  fade *= min(1.,radius*.5)*u_alpha;
  float glow = .7+.3*sin(6.28*b.x + u_time*(1.+b.z));
  tint = mix(vec3(1.,.29,.037), vec3(1.,.85,.55), heat) * (.37+2.*heat) * glow * fade;
}
`;
const dustFrag = `#version 300 es
precision highp float;
in vec3 tint;
out vec4 o;
void main() {
  vec2 p = gl_PointCoord - .5;
  o = vec4(tint * exp(-dot(p,p)*22.),0.);
}
`;
