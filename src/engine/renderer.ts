import { Scenery } from './scenery';
import { PORTS } from '../show/harbour';
import { ShaderProgram, createTarget, destroyTarget, type RenderTarget } from './gl';
import { mat4LookAt, mat4Multiply, mat4Perspective, hexToLinear } from './math';
import { SparkSystem, type SparkForces, defaultForces } from './sparks';
import { FormationRenderer, type FormationParams } from './formations';
export type { FormationParams };
import { RibbonSystem } from './ribbons';
import { FluidSystem } from './fluid';
import { PhotoRing } from './photos';
import { YearDialRenderer, type DialDrawState } from './yearDial';
import fsVert from './shaders/fs.vert.glsl?raw';
import starsFrag from './shaders/stars.frag.glsl?raw';
import trailFrag from './shaders/trail_decay.frag.glsl?raw';
import brightFrag from './shaders/bloom_bright.frag.glsl?raw';
import blurFrag from './shaders/bloom_blur.frag.glsl?raw';
import downFrag from './shaders/bloom_down.frag.glsl?raw';
import compFrag from './shaders/composite.frag.glsl?raw';
import blitFrag from './shaders/blit.frag.glsl?raw';
import moonFrag from './shaders/moon.frag.glsl?raw';
import earthFrag from './shaders/earth.frag.glsl?raw';
import eclipseFrag from './shaders/eclipse.frag.glsl?raw';
import beamFrag from './shaders/beam.frag.glsl?raw';
import glowVert from './shaders/glow.vert.glsl?raw';
import glowFrag from './shaders/glow.frag.glsl?raw';
import skylineFrag from './shaders/skyline.frag.glsl?raw';

export type Quality = 'high' | 'medium' | 'low';

export const QUALITY_PRESETS = {
  high: { dprCap: 2, sparkRows: 192, formationCount: 49152, fluid: { simW: 112, simH: 200, dyeW: 256, dyeH: 448, iterations: 12 } },
  medium: { dprCap: 1.75, sparkRows: 128, formationCount: 32768, fluid: { simW: 84, simH: 150, dyeW: 168, dyeH: 298, iterations: 9 } },
  low: { dprCap: 1.25, sparkRows: 80, formationCount: 20480, fluid: { simW: 64, simH: 114, dyeW: 112, dyeH: 200, iterations: 6 } },
} as const;

export interface StarState {
  intensity: number; warp: number; twinkle: number;
  tint: [number, number, number]; tint2: [number, number, number];
  parallax: [number, number]; warpCenter: [number, number];
}

export interface BodyState {
  moon?: { world: [number, number]; radius: number; light: [number, number, number]; intensity: number; earthshine: number };
  earth?: { world: [number, number]; radius: number; light: [number, number, number]; intensity: number };
  eclipse?: { world: [number, number]; radius: number; corona: number; diamond: number; tintShift: number };
  beam?: { x: number; halfWidth: number; head: number; tail: number; intensity: number; tint: [number, number, number] };
}

export interface GlowItem { pos: [number, number, number]; size: number; color: [number, number, number]; alpha: number; rays: number; }

export interface PostState {
  exposure: number; bloomStrength: number; reflect: number; ripple: number;
  grain: number; vignette: number; caWarp: number; saturation: number;
  horizonGlow: number; flash: number; flashColor: [number, number, number]; fogColor: [number, number, number];
}

export interface FrameState {
  filmTime?: number;
  time: number;
  realDtSafe: number;
  cam: { x: number; y: number; dist: number; fov: number };
  stars: StarState;
  bodies: BodyState;
  fluidGain: number;
  formations: FormationParams[];
  sparkOpts: { sizeScale: number; stretchScale: number; gain: number };
  trail: { tau: number; soft: number; drift: [number, number] };
  post: PostState;
  glows: GlowItem[];
  photo: { alpha: number; glow: number } | null;
  dial?: DialDrawState | null;
  skyline?: number;
  harbour?: {
    ignition: number[];
    lights: { x: number; y: number; color: number[]; power: number; age: number }[];
    dusk: number;
    letter: number;
  };
}

export function defaultPost(): PostState {
  return {
    exposure: 0.92, bloomStrength: 0.5, reflect: 0.6, ripple: 0.68, grain: 0.018,
    vignette: 0.32, caWarp: 0.0035, saturation: 1.06, horizonGlow: 1.0, flash: 0,
    flashColor: [1, 0.92, 0.8], fogColor: [0.45, 0.55, 0.75],
  };
}

export function defaultFrame(): FrameState {
  return {
    time: 0,
    realDtSafe: 0.016,
    cam: { x: 0, y: 2.35, dist: 9.5, fov: 50 },
    stars: { intensity: 0.8, warp: 0, twinkle: 0.7, tint: [0.82, 0.88, 1.0], tint2: [1.0, 0.86, 0.68], parallax: [0, 0], warpCenter: [0.5, 0.58] },
    bodies: {},
    fluidGain: 0,
    formations: [],
    sparkOpts: { sizeScale: 1, stretchScale: 1, gain: 1 },
    trail: { tau: 0.55, soft: 0.32, drift: [0, 0] },
    post: defaultPost(),
    glows: [],
    photo: null,
    dial: null,
    skyline: 0,
  };
}

export class Renderer {
  readonly scenery: Scenery;
  readonly gl: WebGL2RenderingContext;
  readonly quality: Quality;
  readonly sparks: SparkSystem;
  readonly formation: FormationRenderer;
  readonly ribbons: RibbonSystem;
  readonly fluid: FluidSystem;
  readonly photoRing: PhotoRing;
  private dial: YearDialRenderer;
  private fsVao: WebGLVertexArrayObject;
  private cornerVao: WebGLVertexArrayObject;
  private cornerBuf: WebGLBuffer;
  private progStars: ShaderProgram; private progTrail: ShaderProgram; private progBright: ShaderProgram;
  private progBlur: ShaderProgram; private progDown: ShaderProgram; private progComp: ShaderProgram;
  private progBlit: ShaderProgram; private progMoon: ShaderProgram; private progEarth: ShaderProgram;
  private progEclipse: ShaderProgram; private progBeam: ShaderProgram; private progGlow: ShaderProgram; private progSkyline: ShaderProgram;
  private world: RenderTarget | null = null;
  private trail: [RenderTarget, RenderTarget] | null = null;
  private trailIdx = 0;
  private trailTime = -Infinity;
  private bloom0: RenderTarget | null = null;
  private bloom1: RenderTarget | null = null;
  private bloomC0: RenderTarget | null = null;
  private bloomC1: RenderTarget | null = null;
  cssW = 390; cssH = 844; dpr = 1; W = 4; H = 4;
  viewProj = new Float32Array(16);
  projY = 2.14;
  camPos: [number, number, number] = [0, 2.35, 9.5];
  horizonUv = 0.2;

  constructor(public canvas: HTMLCanvasElement, quality: Quality = 'high') {
    this.quality = quality;
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('webgl2-unavailable');
    this.gl = gl;
    const floatOk = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    if (!floatOk) throw new Error('float-fbo-unavailable');
    gl.getExtension('OES_texture_float_linear');
    const preset = QUALITY_PRESETS[quality];
    this.scenery = new Scenery(gl);
    this.fsVao = gl.createVertexArray()!;
    // corner quad VAO for glows
    this.cornerVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.cornerVao);
    this.cornerBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.progStars = new ShaderProgram(gl, fsVert, starsFrag, 'stars');
    this.progTrail = new ShaderProgram(gl, fsVert, trailFrag, 'trail-decay');
    this.progBright = new ShaderProgram(gl, fsVert, brightFrag, 'bloom-bright');
    this.progBlur = new ShaderProgram(gl, fsVert, blurFrag, 'bloom-blur');
    this.progDown = new ShaderProgram(gl, fsVert, downFrag, 'bloom-down');
    this.progComp = new ShaderProgram(gl, fsVert, compFrag, 'composite');
    this.progBlit = new ShaderProgram(gl, fsVert, blitFrag, 'blit');
    this.progMoon = new ShaderProgram(gl, fsVert, moonFrag, 'moon');
    this.progEarth = new ShaderProgram(gl, fsVert, earthFrag, 'earth');
    this.progEclipse = new ShaderProgram(gl, fsVert, eclipseFrag, 'eclipse');
    this.progBeam = new ShaderProgram(gl, fsVert, beamFrag, 'beam');
    this.progGlow = new ShaderProgram(gl, glowVert, glowFrag, 'glow');
    this.progSkyline = new ShaderProgram(gl, fsVert, skylineFrag, 'skyline');

    this.sparks = new SparkSystem(gl, preset.sparkRows, this.fsVao);
    this.formation = new FormationRenderer(gl, preset.formationCount, this.fsVao);
    this.ribbons = new RibbonSystem(gl);
    this.fluid = new FluidSystem(gl, preset.fluid);
    this.photoRing = new PhotoRing(gl);
    this.dial = new YearDialRenderer(gl, this.fsVao);
  }

  get dprCap() { return QUALITY_PRESETS[this.quality].dprCap; }

  resize(cssW: number, cssH: number, dpr: number) {
    const gl = this.gl;
    this.cssW = cssW; this.cssH = cssH; this.dpr = dpr;
    const W = Math.max(8, Math.round(cssW * dpr));
    const H = Math.max(8, Math.round(cssH * dpr));
    if (W === this.W && H === this.H && this.world) return;
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    destroyTarget(gl, this.world); destroyTarget(gl, this.trail?.[0]); destroyTarget(gl, this.trail?.[1]);
    destroyTarget(gl, this.bloom0); destroyTarget(gl, this.bloom1); destroyTarget(gl, this.bloomC0); destroyTarget(gl, this.bloomC1);
    this.world = createTarget(gl, W, H, { format: 'rgba16f', linear: true });
    this.trail = [createTarget(gl, W, H, { format: 'rgba16f', linear: true }), createTarget(gl, W, H, { format: 'rgba16f', linear: true })];
    const bw = Math.max(4, Math.floor(W / 4)), bh = Math.max(4, Math.floor(H / 4));
    const cw = Math.max(4, Math.floor(W / 8)), ch = Math.max(4, Math.floor(H / 8));
    this.bloom0 = createTarget(gl, bw, bh, { format: 'rgba16f', linear: true });
    this.bloom1 = createTarget(gl, bw, bh, { format: 'rgba16f', linear: true });
    this.bloomC0 = createTarget(gl, cw, ch, { format: 'rgba16f', linear: true });
    this.bloomC1 = createTarget(gl, cw, ch, { format: 'rgba16f', linear: true });
    this.trailIdx = 0;
    this.trailTime = -Infinity;
    gl.disable(gl.BLEND);
    for (const t of [this.world, ...this.trail, this.bloom0, this.bloom1, this.bloomC0, this.bloomC1]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resetTrails() {
    const gl = this.gl;
    if (!this.trail) return;
    gl.disable(gl.BLEND);
    for (const t of this.trail) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.trailIdx = 0;
    this.trailTime = -Infinity;
  }

  /** Advance linked simulations; call once per frame before render. */
  update(dtSim: number, time: number, forces?: SparkForces, dtReal = dtSim) {
    const f = forces ?? defaultForces();
    if (dtSim > 0) {
      this.sparks.step(dtSim, time, f);
      this.fluid.step(dtSim);
      this.ribbons.update(dtSim);
      this.photoRing.update(time);
    }
    void dtReal;
  }

  private fs() {
    const gl = this.gl;
    gl.bindVertexArray(this.fsVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private project(wx: number, wy: number): [number, number] {
    const clip = new Float32Array(4);
    const m = this.viewProj;
    clip[0] = m[0] * wx + m[4] * wy + m[12];
    clip[1] = m[1] * wx + m[5] * wy + m[13];
    clip[2] = m[2] * wx + m[6] * wy + m[14];
    clip[3] = m[3] * wx + m[7] * wy + m[15];
    const iw = 1 / (clip[3] || 1e-5);
    return [clip[0] * iw * 0.5 + 0.5, clip[1] * iw * 0.5 + 0.5];
  }

  render(frame: FrameState, trailsOnly = false) {
    const gl = this.gl;
    const W = this.W, H = this.H;
    if (!this.world || !this.trail || !this.bloom0 || !this.bloom1 || !this.bloomC0 || !this.bloomC1) return;
    const { cam } = frame;
    const aspect = W / H;
    const proj = mat4Perspective(new Float32Array(16), (cam.fov * Math.PI) / 180, aspect, 0.1, 80);
    const view = mat4LookAt(new Float32Array(16), [cam.x, cam.y, cam.dist], [0, cam.y, 0], [0, 1, 0]);
    mat4Multiply(this.viewProj, proj, view);
    this.projY = proj[5];
    this.camPos = [cam.x, cam.y, cam.dist];
    const hor = this.project(0, 0);
    this.horizonUv = hor[1];
    const halfH = Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(cam.dist, cam.x);
    const radiusUv = (r: number) => r / (2 * halfH);
    const pxPerUvY = 1 / H;

    // ---------- 1. trail accumulation (decay + additive sparks) ----------
    // A paused or debug-seek frame is a single exposure. Re-presenting it
    // must not add the same particles into the accumulation buffer again.
    if (this.trailTime !== frame.time) {
      const dt = Math.min(frame.realDtSafe, 0.05);
      this.trailTime = frame.time;
      const trailRead = this.trail[this.trailIdx];
      const trailWrite = this.trail[1 - this.trailIdx];
      gl.bindFramebuffer(gl.FRAMEBUFFER, trailWrite.fbo);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      const decay = Math.exp(-dt / Math.max(0.08, frame.trail.tau));
      this.progTrail.use();
      this.progTrail.tex('u_prev', 0, trailRead.tex);
      this.progTrail.v2('u_texel', 1 / W, 1 / H);
      this.progTrail.v2('u_drift', frame.trail.drift[0], frame.trail.drift[1]);
      this.progTrail.f('u_decay', decay);
      this.progTrail.f('u_soft', frame.trail.soft);
      this.fs();
      // additive sparks into trail
      this.sparks.render(this.viewProj, W, H, this.projY, frame.time, {
        ...frame.sparkOpts, gain: frame.sparkOpts.gain * Math.max(0.5, Math.min(2, dt * 60)),
      });
      this.trailIdx = 1 - this.trailIdx;
    }
    if (trailsOnly) return;
    const trailNow = this.trail[this.trailIdx];

    // ---------- 2. world pass ----------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.world.fbo);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // stars
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const st = frame.stars;
    this.progStars.use();
    this.progStars.f('u_time', frame.time);
    this.progStars.f('u_aspect', aspect);
    this.progStars.f('u_intensity', st.intensity);
    this.progStars.f('u_warp', st.warp);
    this.progStars.f('u_twinkle', st.twinkle);
    this.progStars.v2('u_parallax', st.parallax[0], st.parallax[1]);
    this.progStars.v2('u_warpCenter', st.warpCenter[0], st.warpCenter[1]);
    this.progStars.v3('u_tint', st.tint[0], st.tint[1], st.tint[2]);
    this.progStars.v3('u_tint2', st.tint2[0], st.tint2[1], st.tint2[2]);
    this.fs();

    // 2026 year dial (additive, sits behind fireworks and reflects in water)
    if (frame.dial && frame.dial.alpha > 0.001) {
      const uv = this.project(frame.dial.center[0], frame.dial.center[1]);
      const halfH = Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(cam.dist, cam.x);
      this.dial.render(uv, frame.dial.rxWorld / (2 * halfH), frame.dial.ryWorld / (2 * halfH), aspect, frame.time, frame.dial);
      gl.blendFunc(gl.ONE, gl.ONE);
    }

    // harbour skyline silhouette + window lights (premultiplied alpha; reflects in water)
    if (frame.skyline && frame.skyline > 0.001) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.progSkyline.use();
      this.progSkyline.f('u_horizon', this.horizonUv);
      this.progSkyline.f('u_aspect', aspect);
      this.progSkyline.f('u_time', frame.time);
      this.progSkyline.f('u_intensity', frame.skyline);
      this.progSkyline.f('u_height', 2 * halfH);
      this.progSkyline.f('u_letter', frame.harbour?.letter ?? 0);
      this.progSkyline.f('u_dusk', frame.harbour?.dusk ?? 0);
      PORTS.forEach(([x, y], i) => {
        const age = frame.time - (frame.harbour?.ignition[i] ?? -100);
        this.progSkyline.v3(`u_ports[${i}]`, x, y, Math.exp(-age * 3.5));
      });
      for (let i = 0; i < 5; i++) {
        const l = frame.harbour?.lights[i];
        this.progSkyline.v4(`u_bursts[${i}]`, l?.x ?? 0, l?.y ?? 0, l?.power ?? 0, l?.age ?? 0);
        if (l) this.progSkyline.v3(`u_hues[${i}]`, l.color[0], l.color[1], l.color[2]);
      }
      this.fs();
      gl.blendFunc(gl.ONE, gl.ONE);
    }

    // bodies (premultiplied alpha blend)
    const b = frame.bodies;
    if (b.moon || b.earth) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (b.moon) {
        const m = b.moon;
        const uv = this.project(m.world[0], m.world[1]);
        this.progMoon.use();
        this.progMoon.v2('u_center', uv[0], uv[1]);
        this.progMoon.f('u_radius', radiusUv(m.radius));
        this.progMoon.f('u_aspect', aspect);
        this.progMoon.f('u_px', pxPerUvY);
        this.progMoon.f('u_time', frame.time);
        this.progMoon.v3('u_light', m.light[0], m.light[1], m.light[2]);
        this.progMoon.f('u_intensity', m.intensity);
        this.progMoon.f('u_earthshine', m.earthshine);
        this.fs();
      }
      if (b.earth) {
        const e = b.earth;
        const uv = this.project(e.world[0], e.world[1]);
        this.progEarth.use();
        this.progEarth.v2('u_center', uv[0], uv[1]);
        this.progEarth.f('u_radius', radiusUv(e.radius));
        this.progEarth.f('u_aspect', aspect);
        this.progEarth.f('u_px', pxPerUvY);
        this.progEarth.f('u_time', frame.time);
        this.progEarth.v3('u_light', e.light[0], e.light[1], e.light[2]);
        this.progEarth.f('u_intensity', e.intensity);
        this.fs();
      }
    }
    gl.blendFunc(gl.ONE, gl.ONE);

    // fluid smoke
    if (frame.fluidGain > 0.001) {
      this.fluid.draw(frame.fluidGain, frame.time);
    }

    // formation particles (multiple morphing layers)
    for (const fm of frame.formations) {
      if (fm.bright > 0.001) this.formation.render(this.viewProj, W, H, this.projY, frame.time, fm);
    }

    // ribbons
    this.ribbons.render(this.viewProj, this.camPos, frame.time);

    // accumulated trail buffer
    this.progBlit.use();
    this.progBlit.tex('u_tex', 0, trailNow.tex);
    this.progBlit.f('u_gain', 0.9);
    this.fs();

    // beam (Voyager)
    if (b.beam && b.beam.intensity > 0.001) {
      const bm = b.beam;
      this.progBeam.use();
      this.progBeam.f('u_x', bm.x);
      this.progBeam.f('u_halfWidth', bm.halfWidth);
      this.progBeam.f('u_head', bm.head);
      this.progBeam.f('u_tail', bm.tail);
      this.progBeam.f('u_time', frame.time);
      this.progBeam.f('u_intensity', bm.intensity);
      this.progBeam.f('u_aspect', aspect);
      this.progBeam.v3('u_tint', bm.tint[0], bm.tint[1], bm.tint[2]);
      this.fs();
    }

    // glows
    if (frame.glows.length) {
      this.progGlow.use();
      this.progGlow.m4('u_viewProj', this.viewProj);
      gl.bindVertexArray(this.cornerVao);
      for (const g of frame.glows) {
        if (g.alpha <= 0.001) continue;
        this.progGlow.v3('u_center', g.pos[0], g.pos[1], g.pos[2]);
        this.progGlow.f('u_size', g.size);
        this.progGlow.v3('u_color', g.color[0], g.color[1], g.color[2]);
        this.progGlow.f('u_alpha', g.alpha);
        this.progGlow.f('u_rays', g.rays);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      gl.bindVertexArray(null);
    }

    // photo ring
    if (frame.photo && frame.photo.alpha > 0.001) {
      this.photoRing.render(this.viewProj, frame.time, frame.photo.alpha, frame.photo.glow);
    }

    // The occulting disc sits in front of every spark, trail and emissive layer.
    if (b.eclipse) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const e = b.eclipse;
      const uv = this.project(e.world[0], e.world[1]);
      this.progEclipse.use();
      this.progEclipse.v2('u_center', uv[0], uv[1]);
      this.progEclipse.f('u_radius', radiusUv(e.radius));
      this.progEclipse.f('u_aspect', aspect);
      this.progEclipse.f('u_px', pxPerUvY);
      this.progEclipse.f('u_time', frame.time);
      this.progEclipse.f('u_corona', e.corona);
      this.progEclipse.f('u_diamond', e.diamond);
      this.progEclipse.f('u_tintShift', e.tintShift);
      this.fs();
    }

    // ---------- 3. bloom ----------
    gl.disable(gl.BLEND);
    const b0 = this.bloom0, b1 = this.bloom1, c0 = this.bloomC0, c1 = this.bloomC1;
    // bright extract
    gl.bindFramebuffer(gl.FRAMEBUFFER, b0.fbo);
    gl.viewport(0, 0, b0.w, b0.h);
    this.progBright.use();
    this.progBright.tex('u_tex', 0, this.world.tex);
    this.progBright.v2('u_texel', 1 / W, 1 / H);
    this.progBright.f('u_threshold', 1.15);
    this.progBright.f('u_knee', 0.28);
    this.fs();
    // blur H (quarter)
    gl.bindFramebuffer(gl.FRAMEBUFFER, b1.fbo);
    this.progBlur.use();
    this.progBlur.tex('u_tex', 0, b0.tex);
    this.progBlur.v2('u_dir', 1 / b0.w, 0);
    this.fs();
    // blur V (quarter)
    gl.bindFramebuffer(gl.FRAMEBUFFER, b0.fbo);
    this.progBlur.tex('u_tex', 0, b1.tex);
    this.progBlur.v2('u_dir', 0, 1 / b0.h);
    this.fs();
    // down to 1/8
    gl.bindFramebuffer(gl.FRAMEBUFFER, c0.fbo);
    gl.viewport(0, 0, c0.w, c0.h);
    this.progDown.use();
    this.progDown.tex('u_tex', 0, b0.tex);
    this.progDown.v2('u_texel', 1 / b0.w, 1 / b0.h);
    this.fs();
    gl.bindFramebuffer(gl.FRAMEBUFFER, c1.fbo);
    this.progBlur.use();
    this.progBlur.tex('u_tex', 0, c0.tex);
    this.progBlur.v2('u_dir', 1.4 / c0.w, 0);
    this.fs();
    gl.bindFramebuffer(gl.FRAMEBUFFER, c0.fbo);
    this.progBlur.tex('u_tex', 0, c1.tex);
    this.progBlur.v2('u_dir', 0, 1.4 / c0.h);
    this.fs();

    // ---------- 4. composite ----------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    const p = frame.post;
    this.progComp.use();
    this.progComp.tex('u_world', 0, this.world.tex);
    this.progComp.tex('u_bloom', 1, b0.tex);
    this.progComp.tex('u_bloom2', 2, c0.tex);
    this.scenery.apply(this.progComp, frame.filmTime ?? -1, frame.time, aspect);
    this.progComp.f('u_time', frame.time);
    this.progComp.f('u_horizon', Math.min(0.85, Math.max(0.02, this.horizonUv)));
    this.progComp.f('u_aspect', aspect);
    this.progComp.f('u_exposure', p.exposure);
    this.progComp.f('u_bloomStrength', p.bloomStrength);
    this.progComp.f('u_reflect', p.reflect);
    this.progComp.f('u_harbour', frame.skyline ?? 0);
    this.progComp.f('u_ripple', p.ripple);
    this.progComp.f('u_grain', p.grain);
    this.progComp.f('u_vignette', p.vignette);
    this.progComp.f('u_caWarp', p.caWarp);
    this.progComp.f('u_saturation', p.saturation);
    this.progComp.f('u_horizonGlow', p.horizonGlow);
    this.progComp.f('u_flash', p.flash);
    this.progComp.v3('u_fogColor', p.fogColor[0], p.fogColor[1], p.fogColor[2]);
    this.progComp.v3('u_flashColor', p.flashColor[0], p.flashColor[1], p.flashColor[2]);
    this.fs();

    void hexToLinear;
  }
}
