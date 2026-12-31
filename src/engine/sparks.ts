import { ShaderProgram, createTarget, type RenderTarget } from './gl';
import fsVert from './shaders/fs.vert.glsl?raw';
import updFrag from './shaders/sparks_update.frag.glsl?raw';
import renderVert from './shaders/sparks_render.vert.glsl?raw';
import renderFrag from './shaders/sparks_render.frag.glsl?raw';

export const SPARK_TEX_W = 256;

export interface SparkSeed {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; cool: number; size: number; seed: number;
  r: number; g: number; b: number; turb: number;
  drag: number; grav: number; buoy: number; stretch: number;
}

export interface SparkForces {
  curl: number;
  gravity: [number, number, number];
  wind: [number, number, number];
  attractor: [number, number, number];
  attractorAmt: number;
  vortex: [number, number, number, number];
  sink: [number, number, number, number];
}

export function defaultForces(): SparkForces {
  return {
    curl: 0.55,
    gravity: [0, -1.05, 0],
    wind: [0, 0, 0],
    attractor: [0, 0, 0],
    attractorAmt: 0,
    vortex: [0, 3.2, 0, 0],
    sink: [0, 3.2, 0, 0],
  };
}

export class SparkSystem {
  readonly rows: number;
  readonly capacity: number;
  private targets: [RenderTarget, RenderTarget];
  private cur = 0;
  private attr1: WebGLTexture;
  private attr2: WebGLTexture;
  private attr3: WebGLTexture;
  private mA: Float32Array;
  private mB: Float32Array;
  private mA1: Float32Array;
  private mA2: Float32Array;
  private mA3: Float32Array;
  private upd: ShaderProgram;
  private ren: ShaderProgram;
  private vao: WebGLVertexArrayObject;
  private cornerBuf: WebGLBuffer;
  private emptyVao: WebGLVertexArrayObject;
  private cursor = 0;
  private seedObj: SparkSeed = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, cool: 0, size: 0.012, seed: 0,
    r: 1, g: 0.9, b: 0.75, turb: 0.4, drag: 1.2, grav: 1, buoy: 0, stretch: 0.045,
  };
  /** approximate active count for stats */
  spawnedTotal = 0;

  constructor(private gl: WebGL2RenderingContext, rows: number, private fsVao: WebGLVertexArrayObject) {
    this.rows = rows;
    this.capacity = rows * SPARK_TEX_W;
    const N = this.capacity * 4;
    this.mA = new Float32Array(N);
    this.mB = new Float32Array(N);
    this.mA1 = new Float32Array(N);
    this.mA2 = new Float32Array(N);
    this.mA3 = new Float32Array(N);
    this.targets = [
      createTarget(gl, SPARK_TEX_W, rows, { format: 'rgba32f', linear: false, count: 2 }),
      createTarget(gl, SPARK_TEX_W, rows, { format: 'rgba32f', linear: false, count: 2 }),
    ];
    this.attr1 = this.makeAttr(this.mA1);
    this.attr2 = this.makeAttr(this.mA2);
    this.attr3 = this.makeAttr(this.mA3);
    this.upd = new ShaderProgram(gl, fsVert, updFrag, 'sparks-update');
    this.ren = new ShaderProgram(gl, renderVert, renderFrag, 'sparks-render');
    this.emptyVao = fsVao;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.cornerBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.uploadInitialState();
  }

  private makeAttr(data: Float32Array): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SPARK_TEX_W, this.rows, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private uploadInitialState() {
    const gl = this.gl;
    const dead = new Float32Array(this.capacity * 4);
    for (let i = 0; i < this.capacity; i++) { dead[i * 4] = -50; dead[i * 4 + 1] = -50; dead[i * 4 + 2] = 0; dead[i * 4 + 3] = 1e6; }
    for (const t of this.targets) {
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SPARK_TEX_W, this.rows, gl.RGBA, gl.FLOAT, dead);
      gl.bindTexture(gl.TEXTURE_2D, t.tex2!);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SPARK_TEX_W, this.rows, gl.RGBA, gl.FLOAT, dead);
    }
    for (let i = 0; i < this.capacity; i++) {
      this.mA[i * 4] = -50; this.mA[i * 4 + 1] = -50; this.mA[i * 4 + 2] = 0; this.mA[i * 4 + 3] = 1e6;
      this.mA1[i * 4] = 0; this.mA1[i * 4 + 1] = 0; this.mA1[i * 4 + 2] = 0; this.mA1[i * 4 + 3] = 0;
    }
  }

  clear() {
    const gl = this.gl;
    this.mA1.fill(0);
    this.mA2.fill(0);
    this.mA3.fill(0);
    const zero = new Float32Array(this.capacity * 4);
    for (let i = 0; i < this.capacity; i++) { this.mA[i * 4] = -50; this.mA[i * 4 + 1] = -50; this.mA[i * 4 + 2] = 0; this.mA[i * 4 + 3] = 1e6; }
    for (const t of this.targets) {
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SPARK_TEX_W, this.rows, gl.RGBA, gl.FLOAT, this.mA);
      gl.bindTexture(gl.TEXTURE_2D, t.tex2!);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SPARK_TEX_W, this.rows, gl.RGBA, gl.FLOAT, zero);
    }
    for (const tex of [this.attr1, this.attr2, this.attr3]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SPARK_TEX_W, this.rows, gl.RGBA, gl.FLOAT, zero);
    }
    this.cursor = 0;
    this.spawnedTotal = 0;
  }

  /** Spawn n particles via fill callback. Returns start slot. */
  spawn(n: number, fill: (i: number, s: SparkSeed) => void): number {
    const gl = this.gl;
    if (n <= 0) return 0;
    n = Math.min(n, this.capacity);
    if (this.cursor + n > this.capacity) this.cursor = 0;
    const start = this.cursor;
    this.cursor = (this.cursor + n) % this.capacity;
    const s = this.seedObj;
    const { mA, mB, mA1, mA2, mA3 } = this;
    for (let i = 0; i < n; i++) {
      fill(i, s);
      const idx = (start + i) * 4;
      mA[idx] = s.x; mA[idx + 1] = s.y; mA[idx + 2] = s.z; mA[idx + 3] = 0;
      mB[idx] = s.vx; mB[idx + 1] = s.vy; mB[idx + 2] = s.vz; mB[idx + 3] = 0;
      mA1[idx] = s.life; mA1[idx + 1] = s.cool; mA1[idx + 2] = s.size; mA1[idx + 3] = s.seed;
      mA2[idx] = s.r; mA2[idx + 1] = s.g; mA2[idx + 2] = s.b; mA2[idx + 3] = s.turb;
      mA3[idx] = s.drag; mA3[idx + 1] = s.grav; mA3[idx + 2] = s.buoy; mA3[idx + 3] = s.stretch;
    }
    const cur = this.targets[this.cur];
    this.uploadRange(cur.tex, mA, start, n);
    this.uploadRange(cur.tex2!, mB, start, n);
    this.uploadRange(this.attr1, mA1, start, n);
    this.uploadRange(this.attr2, mA2, start, n);
    this.uploadRange(this.attr3, mA3, start, n);
    this.spawnedTotal += n;
    return start;
  }

  private uploadRange(tex: WebGLTexture, src: Float32Array, start: number, count: number) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    let i = 0;
    while (i < count) {
      const idx = start + i;
      const row = Math.floor(idx / SPARK_TEX_W);
      const col = idx % SPARK_TEX_W;
      const len = Math.min(count - i, SPARK_TEX_W - col);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, col, row, len, 1, gl.RGBA, gl.FLOAT, src.subarray(idx * 4, (idx + len) * 4));
      i += len;
    }
  }

  step(dt: number, time: number, f: SparkForces) {
    if (dt <= 0) return;
    const gl = this.gl;
    const read = this.targets[this.cur];
    const write = this.targets[1 - this.cur];
    gl.bindFramebuffer(gl.FRAMEBUFFER, write.fbo);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, SPARK_TEX_W, this.rows);
    gl.disable(gl.BLEND);
    this.upd.use();
    this.upd.tex('u_A', 0, read.tex);
    this.upd.tex('u_B', 1, read.tex2!);
    this.upd.tex('u_A1', 2, this.attr1);
    this.upd.tex('u_A2', 3, this.attr2);
    this.upd.tex('u_A3', 4, this.attr3);
    this.upd.f('u_dt', Math.min(dt, 0.05));
    this.upd.f('u_time', time);
    this.upd.f('u_curl', f.curl);
    this.upd.v3('u_gravity', f.gravity[0], f.gravity[1], f.gravity[2]);
    this.upd.v3('u_wind', f.wind[0], f.wind[1], f.wind[2]);
    this.upd.v3('u_attractor', f.attractor[0], f.attractor[1], f.attractor[2]);
    this.upd.f('u_attractorAmt', f.attractorAmt);
    this.upd.v4('u_vortex', f.vortex[0], f.vortex[1], f.vortex[2], f.vortex[3]);
    this.upd.v4('u_sink', f.sink[0], f.sink[1], f.sink[2], f.sink[3]);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.cur = 1 - this.cur;
  }

  render(viewProj: Float32Array, viewportW: number, viewportH: number, projY: number, time: number, opts: { sizeScale?: number; stretchScale?: number; gain?: number } = {}) {
    const gl = this.gl;
    const read = this.targets[this.cur];
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.ren.use();
    this.ren.m4('u_viewProj', viewProj);
    this.ren.v2('u_viewport', viewportW, viewportH);
    this.ren.f('u_projY', projY);
    this.ren.f('u_time', time);
    this.ren.f('u_sizeScale', opts.sizeScale ?? 1);
    this.ren.f('u_stretchScale', opts.stretchScale ?? 1);
    this.ren.f('u_gain', opts.gain ?? 1);
    this.ren.tex('u_A', 0, read.tex);
    this.ren.tex('u_B', 1, read.tex2!);
    this.ren.tex('u_A1', 2, this.attr1);
    this.ren.tex('u_A2', 3, this.attr2);
    this.ren.tex('u_A3', 4, this.attr3);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.capacity);
    gl.bindVertexArray(null);
  }
}
