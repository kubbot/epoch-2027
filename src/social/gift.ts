import LZString from 'lz-string';

export interface GiftData {
  v?: number;
  name?: string;      // recipient name
  blessing?: string;
  sender?: string;
  photos?: string[];  // data:image/jpeg;base64,...
  room?: string;      // duo room id
  t?: number;
}

interface Packed { n?: string; b?: string; s?: string; p?: string[]; r?: string; t?: number; }

export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function genRoomId(len = 8): string {
  const arr = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
  else for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
  let out = '';
  for (let i = 0; i < len; i++) out += ROOM_ALPHABET[arr[i] % ROOM_ALPHABET.length];
  return out;
}

const cleanText = (s: unknown, max: number): string | undefined => {
  if (typeof s !== 'string') return undefined;
  const t = s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  return t.length ? t : undefined;
};

export function sanitizeGift(raw: unknown): GiftData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = cleanText(r.name ?? r.n, 16);
  const blessing = cleanText(r.blessing ?? r.b, 60);
  const sender = cleanText(r.sender ?? r.s, 16);
  let photos: string[] = [];
  const rp = r.photos ?? r.p;
  if (Array.isArray(rp)) {
    photos = rp
      .filter((p): p is string => typeof p === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p) && p.length <= 400000)
      .slice(0, 4);
  }
  const roomRaw = r.room ?? r.r;
  const room = typeof roomRaw === 'string' && /^[A-Za-z0-9_-]{6,24}$/.test(roomRaw) ? roomRaw : undefined;
  const g: GiftData = { v: 1, name, blessing, sender, photos, room, t: typeof r.t === 'number' ? r.t : Date.now() };
  if (!g.name && !g.blessing && !photos.length && !g.room) return null;
  return g;
}

export function encodeGift(g: GiftData): string {
  const packed: Packed = {
    n: g.name || undefined, b: g.blessing || undefined, s: g.sender || undefined,
    p: g.photos && g.photos.length ? g.photos : undefined,
    r: g.room || undefined, t: g.t || Date.now(),
  };
  return LZString.compressToEncodedURIComponent(JSON.stringify(packed));
}

export function decodeGift(code: string): GiftData | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(code);
    if (!json) return null;
    return sanitizeGift(JSON.parse(json));
  } catch {
    return null;
  }
}

export function readGiftFromLocation(href: string = location.href): GiftData | null {
  const hashIdx = href.indexOf('#');
  if (hashIdx < 0) return null;
  const hash = href.slice(hashIdx + 1);
  const m = /(?:^|&)g=([^&]+)/.exec(hash);
  if (!m) return null;
  return decodeGift(m[1]);
}

export function buildGiftLink(g: GiftData, base?: string): string {
  const href = base || (location.origin + location.pathname);
  const url = new URL(href);
  url.hash = 'g=' + encodeGift({ ...g, v: 1, t: g.t || Date.now() });
  url.searchParams.delete('gift');
  url.searchParams.delete('seek');
  url.searchParams.delete('auto');
  url.searchParams.delete('t');
  return url.toString();
}

export async function compressPhoto(file: File | Blob): Promise<string> {
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  } catch {
    const url = URL.createObjectURL(file);
    try { bitmap = await loadImageElement(url); } finally { URL.revokeObjectURL(url); }
  }
  const w = (bitmap as ImageBitmap).width || (bitmap as HTMLImageElement).naturalWidth;
  const h = (bitmap as ImageBitmap).height || (bitmap as HTMLImageElement).naturalHeight;
  const attempts: [number, number][] = [[208, 0.68], [184, 0.62], [160, 0.56], [136, 0.5], [112, 0.45]];
  let best = '';
  for (const [size, q] of attempts) {
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    const side = Math.min(w, h);
    const sx = (w - side) / 2, sy = (h - side) / 2;
    ctx.drawImage(bitmap as CanvasImageSource, sx, sy, side, side, 0, 0, size, size);
    best = canvas.toDataURL('image/jpeg', q);
    if (best.length <= 6800) break;
  }
  if ('close' in bitmap && typeof (bitmap as ImageBitmap).close === 'function') (bitmap as ImageBitmap).close();
  return best;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image-decode-failed'));
    img.src = url;
  });
}

export const BLESSING_IDEAS = [
  '零点，一起看烟花吗？',
  '明年，我们一起去看海吧',
  '新年快乐，我很想你',
  '明年也想和你吃很多顿饭',
  '爸妈，新年快乐。很快就回家',
] as const;

export const NAME_SUGGESTIONS = ['新年快乐', '万事顺遂', '平安喜乐', '得偿所愿', '岁岁欢愉'];

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallthrough */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function canNativeShare(): boolean {
  return typeof navigator.share === 'function';
}

export async function nativeShare(data: ShareData): Promise<'shared' | 'cancelled' | 'failed'> {
  if (!canNativeShare()) return 'failed';
  try {
    await navigator.share(data);
    return 'shared';
  } catch (e) {
    const err = e as DOMException;
    if (err && err.name === 'AbortError') return 'cancelled';
    return 'failed';
  }
}
