export class ShaderProgram {
  readonly prog: WebGLProgram;
  private cache = new Map<string, WebGLUniformLocation | null>();
  constructor(private gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string, public readonly name = 'program') {
    const vs = compile(gl, gl.VERTEX_SHADER, vsSrc, name + ':vs');
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc, name + ':fs');
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      throw new Error(`Program link failed [${name}]: ${log}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.prog = p;
  }
  use() {
    this.gl.useProgram(this.prog);
    return this;
  }
  loc(n: string): WebGLUniformLocation | null {
    if (!this.cache.has(n)) this.cache.set(n, this.gl.getUniformLocation(this.prog, n));
    return this.cache.get(n)!;
  }
  f(n: string, v: number) { this.gl.uniform1f(this.loc(n), v); return this; }
  i(n: string, v: number) { this.gl.uniform1i(this.loc(n), v); return this; }
  v2(n: string, x: number, y: number) { this.gl.uniform2f(this.loc(n), x, y); return this; }
  v3(n: string, x: number, y: number, z: number) { this.gl.uniform3f(this.loc(n), x, y, z); return this; }
  v4(n: string, x: number, y: number, z: number, w: number) { this.gl.uniform4f(this.loc(n), x, y, z, w); return this; }
  m4(n: string, m: Float32Array) { this.gl.uniformMatrix4fv(this.loc(n), false, m); return this; }
  tex(n: string, unit: number, tex: WebGLTexture | null, target: number = this.gl.TEXTURE_2D) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, tex);
    gl.uniform1i(this.loc(n), unit);
    return this;
  }
}

function compile(gl: WebGL2RenderingContext, type: number, src: string, label: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    const numbered = src.split('\n').map((l, i) => `${String(i + 1).padStart(3)} | ${l}`).join('\n');
    console.error(`Shader compile error [${label}]: ${log}\n${numbered}`);
    throw new Error(`Shader compile failed [${label}]: ${log}`);
  }
  return sh;
}

export interface TargetOpts {
  format?: 'rgba16f' | 'rgba32f' | 'rgba8';
  linear?: boolean;
  depth?: boolean;
  count?: number;
}

export interface RenderTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  tex2?: WebGLTexture;
  w: number;
  h: number;
}

export function createTarget(gl: WebGL2RenderingContext, w: number, h: number, opts: TargetOpts = {}): RenderTarget {
  const { format = 'rgba16f', linear = true, depth = false, count = 1 } = opts;
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const internal = format === 'rgba16f' ? gl.RGBA16F : format === 'rgba32f' ? gl.RGBA32F : gl.RGBA8;
  const type = format === 'rgba16f' ? gl.HALF_FLOAT : format === 'rgba32f' ? gl.FLOAT : gl.UNSIGNED_BYTE;
  const filter = linear ? gl.LINEAR : gl.NEAREST;
  const makeTex = () => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  const t1 = makeTex();
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t1, 0);
  let t2: WebGLTexture | undefined;
  if (count > 1) {
    t2 = makeTex();
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, t2, 0);
  }
  if (depth) {
    const rb = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`Framebuffer incomplete: 0x${status.toString(16)} (${w}x${h}, ${format})`);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex: t1, tex2: t2, w, h };
}

export function destroyTarget(gl: WebGL2RenderingContext, t: RenderTarget | null | undefined) {
  if (!t) return;
  gl.deleteFramebuffer(t.fbo);
  gl.deleteTexture(t.tex);
  if (t.tex2) gl.deleteTexture(t.tex2);
}

export function createDataTexture(gl: WebGL2RenderingContext, w: number, h: number, data: Float32Array, format: 'rgba32f' | 'rgba16f' = 'rgba32f'): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, format === 'rgba32f' ? gl.RGBA32F : gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}
