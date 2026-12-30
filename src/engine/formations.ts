import { ShaderProgram } from './gl';
import vert from './shaders/formation.vert.glsl?raw';
import frag from './shaders/formation.frag.glsl?raw';
import { SHAPE_COUNT, SHAPE_LAYERS, SHAPE_SIZE } from '../show/shapes';

export interface FormationParams {
  layerA: number;
  layerB: number;
  mix: number;
  mixSpread: number;
  breath: number;
  spread: number;
  sizeScale: number;
  swirl: number;
  collapse: number;
  center: [number, number, number];
  colA: [number, number, number];
  colB: [number, number, number];
  bright: number;
  twinkle: number;
  glintFrac: number;
}

export function defaultFormationParams(): FormationParams {
  return {
    layerA: 0, layerB: 0, mix: 0, mixSpread: 0.5, breath: 0.02, spread: 0.0,
    sizeScale: 1, swirl: 0, collapse: 0, center: [0, 3.45, 0],
    colA: [1, 0.85, 0.62], colB: [1, 0.92, 0.78], bright: 1.0, twinkle: 0.35, glintFrac: 0.04,
  };
}

export class FormationRenderer {
  private tex: WebGLTexture;
  private prog: ShaderProgram;
  private vao: WebGLVertexArrayObject;
  private cornerBuf: WebGLBuffer;
  readonly count: number;

  constructor(private gl: WebGL2RenderingContext, count: number, fsVao: WebGLVertexArrayObject) {
    this.count = count;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, SHAPE_SIZE, SHAPE_SIZE, SHAPE_LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex = tex;
    this.prog = new ShaderProgram(gl, vert, frag, 'formation');
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.cornerBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    void fsVao;
  }

  updateLayer(layer: number, data: Float32Array) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    const n = Math.min(data.length / 4, SHAPE_COUNT);
    let padded = data;
    if (n < SHAPE_COUNT) {
      padded = new Float32Array(SHAPE_COUNT * 4);
      for (let i = 0; i < SHAPE_COUNT; i++) { padded[i * 4 + 1] = -100; }
      if (n > 0) padded.set(data.subarray(0, n * 4));
    }
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, SHAPE_SIZE, SHAPE_SIZE, 1, gl.RGBA, gl.FLOAT, padded);
  }

  render(viewProj: Float32Array, viewportW: number, viewportH: number, projY: number, time: number, p: FormationParams) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.prog.use();
    this.prog.m4('u_viewProj', viewProj);
    this.prog.v2('u_viewport', viewportW, viewportH);
    this.prog.f('u_projY', projY);
    this.prog.f('u_time', time);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    this.prog.i('u_shapes', 0);
    this.prog.i('u_layerA', p.layerA);
    this.prog.i('u_layerB', p.layerB);
    this.prog.f('u_mix', p.mix);
    this.prog.f('u_mixSpread', p.mixSpread);
    this.prog.f('u_breath', p.breath);
    this.prog.f('u_spread', p.spread);
    this.prog.f('u_sizeScale', p.sizeScale);
    this.prog.f('u_swirl', p.swirl);
    this.prog.f('u_collapse', p.collapse);
    this.prog.f('u_bright', p.bright);
    this.prog.f('u_twinkle', p.twinkle);
    this.prog.f('u_glintFrac', p.glintFrac);
    this.prog.v3('u_center', p.center[0], p.center[1], p.center[2]);
    this.prog.v3('u_colA', p.colA[0], p.colA[1], p.colA[2]);
    this.prog.v3('u_colB', p.colB[0], p.colB[1], p.colB[2]);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.count);
    gl.bindVertexArray(null);
  }
}
