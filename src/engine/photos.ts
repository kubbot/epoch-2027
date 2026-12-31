import { ShaderProgram } from './gl';
import vert from './shaders/photo.vert.glsl?raw';
import frag from './shaders/photo.frag.glsl?raw';
import { FINALE_RING } from '../show/shapes';

export class PhotoRing {
  private prog: ShaderProgram;
  private vao: WebGLVertexArrayObject;
  private cornerBuf: WebGLBuffer;
  private textures: WebGLTexture[] = [];
  angle = 0;
  private pulse = 0;

  constructor(private gl: WebGL2RenderingContext) {
    this.prog = new ShaderProgram(gl, vert, frag, 'photo-ring');
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.cornerBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  get count() { return this.textures.length; }

  clear() {
    for (const t of this.textures) this.gl.deleteTexture(t);
    this.textures = [];
  }

  async setPhotos(urls: string[]) {
    const gl = this.gl;
    this.clear();
    for (const url of urls.slice(0, 4)) {
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        if (img.decode) { await img.decode().catch(() => new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('img')); })); }
        else { await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('img')); }); }
        const tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.textures.push(tex);
      } catch {
        // skip invalid photo
      }
    }
  }

  update(time: number) {
    this.angle = (time - 139) * 0.35 + 0.9;
    this.pulse = 0.5 + 0.5 * Math.sin(this.angle * 4.0);
  }

  render(viewProj: Float32Array, time: number, alpha: number, glow: number) {
    if (!this.textures.length || alpha <= 0.002) return;
    const gl = this.gl;
    const n = this.textures.length;
    const R = FINALE_RING.R;
    const items = this.textures.map((tex, k) => {
      const a = this.angle + (k * Math.PI * 2) / n;
      return {
        tex,
        x: FINALE_RING.cx + Math.cos(a) * R,
        y: FINALE_RING.cy + Math.sin(a) * R * FINALE_RING.sy,
        z: FINALE_RING.cz + Math.sin(a) * R * FINALE_RING.cz2,
        s: Math.sin(a),
      };
    }).sort((p, q) => p.z - q.z);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use();
    this.prog.m4('u_viewProj', viewProj);
    this.prog.f('u_time', time);
    this.prog.f('u_alpha', alpha);
    this.prog.f('u_glow', glow);
    this.prog.v3('u_tint', 1.0, 0.82, 0.56);
    gl.bindVertexArray(this.vao);
    for (const it of items) {
      const depthBoost = 0.92 + 0.08 * it.s;
      this.prog.v3('u_center', it.x, it.y, it.z);
      this.prog.f('u_size', 0.30 * depthBoost);
      this.prog.f('u_pulse', this.pulse);
      this.prog.tex('u_photo', 0, it.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindVertexArray(null);
  }
}
