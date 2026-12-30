import { ShaderProgram, createTarget, type RenderTarget } from './gl';
import vert from './shaders/fluid.vert.glsl?raw';
import curlFrag from './shaders/fluid_curl.frag.glsl?raw';
import vortFrag from './shaders/fluid_vorticity.frag.glsl?raw';
import divFrag from './shaders/fluid_divergence.frag.glsl?raw';
import pressFrag from './shaders/fluid_pressure.frag.glsl?raw';
import gradFrag from './shaders/fluid_gradient.frag.glsl?raw';
import advectFrag from './shaders/fluid_advect.frag.glsl?raw';
import splatFrag from './shaders/fluid_splat.frag.glsl?raw';
import scaleFrag from './shaders/fluid_scale.frag.glsl?raw';
import displayFrag from './shaders/fluid_display.frag.glsl?raw';

export interface FluidOpts { simW?: number; simH?: number; dyeW?: number; dyeH?: number; iterations?: number; }

export class FluidSystem {
  private simW: number; private simH: number; private dyeW: number; private dyeH: number;
  private iterations: number;
  private curlP: ShaderProgram; private vortP: ShaderProgram; private divP: ShaderProgram;
  private pressP: ShaderProgram; private gradP: ShaderProgram; private advectP: ShaderProgram;
  private splatP: ShaderProgram; private scaleP: ShaderProgram; private displayP: ShaderProgram;
  private velocity: [RenderTarget, RenderTarget];
  private dye: [RenderTarget, RenderTarget];
  private pressure: [RenderTarget, RenderTarget];
  private divergence: RenderTarget;
  private curl: RenderTarget;
  private vao: WebGLVertexArrayObject;
  private quadBuf: WebGLBuffer;
  private vIdx = 0; private dIdx = 0; private pIdx = 0;
  private curlStrength = 15;
  dyeDissipation = 0.42;
  enabled = false;

  constructor(private gl: WebGL2RenderingContext, o: FluidOpts = {}) {
    this.simW = o.simW ?? 96; this.simH = o.simH ?? 172;
    this.dyeW = o.dyeW ?? 180; this.dyeH = o.dyeH ?? 320;
    this.iterations = o.iterations ?? 10;
    this.curlP = new ShaderProgram(gl, vert, curlFrag, 'fluid-curl');
    this.vortP = new ShaderProgram(gl, vert, vortFrag, 'fluid-vort');
    this.divP = new ShaderProgram(gl, vert, divFrag, 'fluid-div');
    this.pressP = new ShaderProgram(gl, vert, pressFrag, 'fluid-press');
    this.gradP = new ShaderProgram(gl, vert, gradFrag, 'fluid-grad');
    this.advectP = new ShaderProgram(gl, vert, advectFrag, 'fluid-advect');
    this.splatP = new ShaderProgram(gl, vert, splatFrag, 'fluid-splat');
    this.scaleP = new ShaderProgram(gl, vert, scaleFrag, 'fluid-scale');
    this.displayP = new ShaderProgram(gl, vert, displayFrag, 'fluid-display');
    const mk = (w: number, h: number) => {
      const a = createTarget(gl, w, h, { format: 'rgba16f', linear: true });
      const b = createTarget(gl, w, h, { format: 'rgba16f', linear: true });
      return [a, b] as [RenderTarget, RenderTarget];
    };
    this.velocity = mk(this.simW, this.simH);
    this.dye = mk(this.dyeW, this.dyeH);
    this.pressure = mk(this.simW, this.simH);
    this.divergence = createTarget(gl, this.simW, this.simH, { format: 'rgba16f', linear: false });
    this.curl = createTarget(gl, this.simW, this.simH, { format: 'rgba16f', linear: false });
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.quadBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.clear();
  }

  private blit(target: RenderTarget | null, w: number, h: number) {
    const gl = this.gl;
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.viewport(0, 0, w, h);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  clear() {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    for (const t of [...this.velocity, ...this.dye, ...this.pressure, this.divergence, this.curl]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.vIdx = 0; this.dIdx = 0; this.pIdx = 0;
  }

  splat(px: number, py: number, vx: number, vy: number, r: number, g: number, b: number, radius = 0.0028, dyeOnly = false) {
    const gl = this.gl;
    const aspect = this.dyeH / this.dyeW;
    // velocity splat
    if (!dyeOnly) {
      const vel = this.velocity[this.vIdx];
      const out = this.velocity[1 - this.vIdx];
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
      gl.viewport(0, 0, this.simW, this.simH);
      gl.disable(gl.BLEND);
      this.splatP.use();
      this.splatP.tex('u_src', 0, vel.tex);
      this.splatP.v2('u_point', px, py);
      this.splatP.f('u_aspect', this.simH / this.simW);
      this.splatP.f('u_radius', radius);
      this.splatP.v4('u_color', vx, vy, 0, 0);
      this.blit(out, 0, 0);
      this.vIdx = 1 - this.vIdx;
    }
    // dye splat
    {
      const dye = this.dye[this.dIdx];
      const out = this.dye[1 - this.dIdx];
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
      gl.viewport(0, 0, this.dyeW, this.dyeH);
      gl.disable(gl.BLEND);
      this.splatP.use();
      this.splatP.tex('u_src', 0, dye.tex);
      this.splatP.v2('u_point', px, py);
      this.splatP.f('u_aspect', aspect);
      this.splatP.f('u_radius', radius);
      this.splatP.v4('u_color', r, g, b, 0);
      this.blit(out, 0, 0);
      this.dIdx = 1 - this.dIdx;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  step(dt: number) {
    if (!this.enabled || dt <= 0) return;
    const gl = this.gl;
    dt = Math.min(dt, 0.033);
    const simTexel = [1 / this.simW, 1 / this.simH] as const;
    const dyeTexel = [1 / this.dyeW, 1 / this.dyeH] as const;
    gl.disable(gl.BLEND);

    // curl
    this.curlP.use();
    this.curlP.v2('u_texel', simTexel[0], simTexel[1]);
    this.curlP.tex('u_vel', 0, this.velocity[this.vIdx].tex);
    this.blit(this.curl, 0, 0);

    // vorticity confinement
    this.vortP.use();
    this.vortP.v2('u_texel', simTexel[0], simTexel[1]);
    this.vortP.tex('u_vel', 0, this.velocity[this.vIdx].tex);
    this.vortP.tex('u_curl', 1, this.curl.tex);
    this.vortP.f('u_curlStrength', this.curlStrength);
    this.vortP.f('u_dt', dt);
    this.blit(this.velocity[1 - this.vIdx], 0, 0);
    this.vIdx = 1 - this.vIdx;

    // divergence
    this.divP.use();
    this.divP.v2('u_texel', simTexel[0], simTexel[1]);
    this.divP.tex('u_vel', 0, this.velocity[this.vIdx].tex);
    this.blit(this.divergence, 0, 0);

    // pressure decay
    this.scaleP.use();
    this.scaleP.v2('u_texel', simTexel[0], simTexel[1]);
    this.scaleP.tex('u_src', 0, this.pressure[this.pIdx].tex);
    this.scaleP.f('u_value', 0.8);
    this.blit(this.pressure[1 - this.pIdx], 0, 0);
    this.pIdx = 1 - this.pIdx;

    // Jacobi pressure
    this.pressP.use();
    this.pressP.v2('u_texel', simTexel[0], simTexel[1]);
    this.pressP.tex('u_divergence', 1, this.divergence.tex);
    for (let i = 0; i < this.iterations; i++) {
      this.pressP.tex('u_pressure', 0, this.pressure[this.pIdx].tex);
      this.blit(this.pressure[1 - this.pIdx], 0, 0);
      this.pIdx = 1 - this.pIdx;
    }

    // subtract gradient
    this.gradP.use();
    this.gradP.v2('u_texel', simTexel[0], simTexel[1]);
    this.gradP.tex('u_pressure', 0, this.pressure[this.pIdx].tex);
    this.gradP.tex('u_vel', 1, this.velocity[this.vIdx].tex);
    this.blit(this.velocity[1 - this.vIdx], 0, 0);
    this.vIdx = 1 - this.vIdx;

    // advect velocity
    this.advectP.use();
    this.advectP.v2('u_texel', simTexel[0], simTexel[1]);
    this.advectP.tex('u_vel', 0, this.velocity[this.vIdx].tex);
    this.advectP.tex('u_src', 1, this.velocity[this.vIdx].tex);
    this.advectP.f('u_dt', dt);
    this.advectP.f('u_dissipation', 0.12);
    this.blit(this.velocity[1 - this.vIdx], 0, 0);
    this.vIdx = 1 - this.vIdx;

    // advect dye
    this.advectP.use();
    this.advectP.v2('u_texel', dyeTexel[0], dyeTexel[1]);
    this.advectP.tex('u_vel', 0, this.velocity[this.vIdx].tex);
    this.advectP.tex('u_src', 1, this.dye[this.dIdx].tex);
    this.advectP.f('u_dt', dt);
    this.advectP.f('u_dissipation', this.dyeDissipation);
    this.blit(this.dye[1 - this.dIdx], 0, 0);
    this.dIdx = 1 - this.dIdx;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Draw smoke into the currently bound framebuffer (additive). */
  draw(gain: number, time: number) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.displayP.use();
    this.displayP.tex('u_dye', 0, this.dye[this.dIdx].tex);
    this.displayP.v2('u_texel', 1 / this.dyeW, 1 / this.dyeH);
    this.displayP.f('u_gain', gain);
    this.displayP.f('u_time', time);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
