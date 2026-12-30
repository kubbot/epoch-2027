import { ShaderProgram } from './gl';
import vert from './shaders/ribbon.vert.glsl?raw';
import frag from './shaders/ribbon.frag.glsl?raw';

const MAX_RIBBONS = 28;
const MAX_POINTS = 72;
const FLOATS_PER_VERT = 8;
const FLOATS_PER_RIBBON = MAX_POINTS * 2 * FLOATS_PER_VERT;

export interface RibbonStyle {
  tint: [number, number, number];
  width: number;
  alpha: number;
  heat: number;
  life: number;
  seed?: number;
}

interface Pt { x: number; y: number; z: number; age: number; }

export class RibbonHandle {
  active = false;
  emitting = false;
  style: RibbonStyle = { tint: [1, 0.85, 0.65], width: 0.03, alpha: 1, heat: 1, life: 1.1, seed: 0 };
  points: Pt[] = [];
  slot = 0;
  constructor() {
    for (let i = 0; i < MAX_POINTS; i++) this.points.push({ x: 0, y: 0, z: 0, age: 999 });
  }
  start(style: RibbonStyle, x: number, y: number, z: number) {
    this.style = { ...style };
    this.active = true;
    this.emitting = true;
    this.points.length = 0;
    this.points.push({ x, y, z, age: 0 });
    return this;
  }
  push(x: number, y: number, z: number) {
    if (!this.active) return;
    // avoid dense duplicates
    const p0 = this.points[0];
    if (p0 && Math.hypot(p0.x - x, p0.y - y, p0.z - z) < 0.004) { p0.age = 0; return; }
    this.points.unshift({ x, y, z, age: 0 });
    if (this.points.length > MAX_POINTS) this.points.length = MAX_POINTS;
  }
  stop() { this.emitting = false; }
}

export class RibbonSystem {
  private prog: ShaderProgram;
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private data: Float32Array;
  private pool: RibbonHandle[] = [];

  constructor(private gl: WebGL2RenderingContext) {
    this.prog = new ShaderProgram(gl, vert, frag, 'ribbon');
    this.data = new Float32Array(MAX_RIBBONS * FLOATS_PER_RIBBON);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS_PER_VERT * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 28);
    gl.bindVertexArray(null);
    for (let i = 0; i < MAX_RIBBONS; i++) {
      const h = new RibbonHandle();
      h.slot = i;
      this.pool.push(h);
    }
  }

  spawn(style: RibbonStyle, x: number, y: number, z: number): RibbonHandle | null {
    let h = this.pool.find((r) => !r.active);
    if (!h) {
      // recycle the ribbon with the fewest points
      h = this.pool.reduce((a, b) => (a.points.length <= b.points.length ? a : b));
    }
    return h.start({ ...style, seed: style.seed ?? Math.random() }, x, y, z);
  }

  update(dt: number) {
    for (const h of this.pool) {
      if (!h.active) continue;
      const life = h.style.life;
      for (const p of h.points) p.age += dt;
      while (h.points.length && h.points[h.points.length - 1].age > life) h.points.pop();
      if (h.points.length) {
        while (h.points.length > 1 && h.points[h.points.length - 1].age > life * 0.98) h.points.pop();
      }
      if (!h.points.length) h.active = false;
    }
  }

  clear() {
    for (const h of this.pool) { h.active = false; h.points.length = 0; }
  }

  render(viewProj: Float32Array, camPos: [number, number, number], time: number) {
    const gl = this.gl;
    const data = this.data;
    let any = false;
    for (const h of this.pool) {
      if (!h.active || h.points.length < 2) continue;
      const n = h.points.length;
      const base = h.slot * FLOATS_PER_RIBBON;
      const life = h.style.life;
      for (let j = 0; j < n; j++) {
        const p = h.points[j];
        const prev = h.points[Math.max(0, j - 1)];
        const next = h.points[Math.min(n - 1, j + 1)];
        let tx = prev.x - next.x, ty = prev.y - next.y, tz = prev.z - next.z;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        const age = Math.max(0, Math.min(1, 1 - p.age / life));
        const o = base + j * 2 * FLOATS_PER_VERT;
        for (let s = 0; s < 2; s++) {
          const oo = o + s * FLOATS_PER_VERT;
          data[oo] = p.x; data[oo + 1] = p.y; data[oo + 2] = p.z;
          data[oo + 3] = tx; data[oo + 4] = ty; data[oo + 5] = tz;
          data[oo + 6] = s === 0 ? -1 : 1; data[oo + 7] = age;
        }
      }
      any = true;
    }
    if (!any) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.prog.use();
    this.prog.m4('u_viewProj', viewProj);
    this.prog.v3('u_camPos', camPos[0], camPos[1], camPos[2]);
    this.prog.f('u_time', time);
    for (const h of this.pool) {
      if (!h.active || h.points.length < 2) continue;
      const n = h.points.length;
      this.prog.v3('u_tint', h.style.tint[0], h.style.tint[1], h.style.tint[2]);
      this.prog.f('u_width', h.style.width);
      this.prog.f('u_alpha', h.style.alpha);
      this.prog.f('u_heat', h.style.heat);
      this.prog.f('u_seed', h.style.seed ?? 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, h.slot * MAX_POINTS * 2, n * 2);
    }
    gl.bindVertexArray(null);
  }
}
