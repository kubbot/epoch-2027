import { type ShaderProgram } from './gl';
import { locationAt, type Place } from '../show/locations';

const files = import.meta.glob<string>('../assets/views/*.webp', { eager: true, query: '?url', import: 'default' });
const urls = new Map(Object.entries(files).map(([path, url]) =>
  [path.split('/').pop()!.replace('.webp', '') as Place, url]));

interface Source { photo: HTMLImageElement; loaded: Promise<boolean> }

/** One GPU texture, with a small look-ahead window on phones. If an image is
 * late we keep the real-time display rather than stalling the soundtrack. */
export class Scenery {
  private images = new Map<Place, Source>();
  private texture: WebGLTexture;
  private current?: Place;
  private exporting = false;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private gl: WebGL2RenderingContext) {
    this.texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.activeTexture(gl.TEXTURE0);
    this.load('kowloon');
    this.load('hk-gold');
  }
  private load(name: Place) {
    const known = this.images.get(name);
    if (known) return known;
    const photo = new Image();
    photo.decoding = 'async';
    photo.src = urls.get(name)!;
    const source = {photo, loaded: photo.decode().then(() => true, () => false)};
    this.images.set(name,source);
    return source;
  }
  async ready() {
    // Frame export must never depend on how long a fetch or decode took.
    this.exporting = true;
    await Promise.all([...urls.keys()].map(async name => {
      if (!await this.load(name).loaded) throw Error('Missing location ' + name);
    }));
    return [...urls.keys()];
  }
  apply(program: ShaderProgram, g: number, t: number, aspect: number) {
    const scene = locationAt(g, this.reduced ? 0 : t, aspect > 1);
    const next = locationAt(g < 0 ? 0 : g+2.1);
    if (next) this.load(next.name);
    program.tex('u_view',3,this.texture);
    program.f('u_mix',0);
    if (!scene) return;
    const {name,opacity,kind,horizon,live,travel} = scene;
    const {photo} = this.load(name);
    if (!this.exporting && this.images.size > 3) {
      for (const id of this.images.keys()) {
        if (id !== name && id !== next?.name) this.images.delete(id);
        if (this.images.size <= 3) break;
      }
    }
    if (!photo.complete || !photo.naturalWidth) return;
    if (this.current !== name) {
      const gl = this.gl;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo);
      this.current = name;
    }
    let [cx,cy,zoom] = scene.camera;
    if (aspect > 1.1 && name === 'tokyo') cy = .307;
    if (aspect > 1.1 && name === 'kowloon') cy = .525;
    if (aspect > 1.1 && name === 'fuji') cy = .58;
    if (aspect > 1.1 && name === 'victoria') cy = .71;
    if (this.reduced) zoom = 1;
    if (aspect > 1.1 && name === 'ridge') zoom = Math.min(zoom,1.45);
    const sourceAspect = photo.naturalWidth / photo.naturalHeight;
    const w = Math.min(1,aspect/sourceAspect)/zoom;
    const h = Math.min(1,sourceAspect/aspect)/zoom;
    const centre = (v: number, width: number) => Math.min(1-width/2,Math.max(width/2,v));
    // Above the ridge the photograph ends a few pixels above the summit.
    // Leave headroom for sky instead of putting the peak behind the controls.
    const top = name === 'ridge' ? Math.min(1-h/2,cy) : centre(cy,h);
    program.v4('u_lens',centre(cx,w),top,w,h);
    program.v4('u_location',kind,horizon,live,travel);
    program.f('u_mix',opacity);
  }
}
