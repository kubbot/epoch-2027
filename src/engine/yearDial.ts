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
  constructor(private gl: WebGL2RenderingContext, private fsVao: WebGLVertexArrayObject) {
    this.prog = new ShaderProgram(gl, fsVert, frag, 'year-dial');
  }

  render(centerUv: [number, number], rxUv: number, ryUv: number, aspect: number, time: number, s: DialDrawState) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.prog.use();
    this.prog.f('u_aspect', aspect);
    this.prog.f('u_time', time);
    this.prog.f('u_progress', s.progress);
    this.prog.f('u_alpha', s.alpha);
    this.prog.f('u_pulse', s.pulse);
    this.prog.f('u_cover', s.cover ? 1 : 0);
    this.prog.f('u_gather', s.gather ?? 0);
    this.prog.f('u_ruler', s.lightDay ?? -1);
    this.prog.v2('u_center', centerUv[0], centerUv[1]);
    this.prog.f('u_rx', rxUv);
    this.prog.f('u_ry', ryUv);
    const loc = this.prog.loc('u_cols');
    if (loc) gl.uniform3fv(loc, s.colors);
    gl.bindVertexArray(this.fsVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
