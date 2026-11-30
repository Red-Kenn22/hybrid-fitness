/**
 * Progress-photo image processing, all on-device: crop/scale with a canvas, encode as WebP
 * (JPEG where WebP encoding is unsupported) and keep every image well under Firestore's
 * 1 MiB document limit.
 */

export const PHOTO_ASPECT = 3 / 4; // portrait width / height
const FULL_LONG_EDGE = 1440;
const THUMB_W = 240;
const THUMB_H = 320;
/** Leaves headroom under Firestore's 1,048,576-byte document limit. */
const MAX_IMAGE_BYTES = 850_000;

export interface ProcessedPhoto {
  image: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

type Source = CanvasImageSource & { width?: number; height?: number };

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

function toBlob(c: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), type, quality),
  );
}

/** WebP if the browser can encode it, otherwise JPEG; lowers quality until under maxBytes. */
export async function encode(c: HTMLCanvasElement, quality: number, maxBytes = MAX_IMAGE_BYTES): Promise<Blob> {
  let q = quality;
  let blob = await toBlob(c, 'image/webp', q);
  const type = blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  if (type === 'image/jpeg') blob = await toBlob(c, type, q);
  while (blob.size > maxBytes && q > 0.4) {
    q -= 0.1;
    blob = await toBlob(c, type, q);
  }
  if (blob.size > maxBytes) throw new Error('Photo is too large to save');
  return blob;
}

/** Centre crop of a sw×sh source to the given aspect (width / height). */
export function centreCrop(sw: number, sh: number, aspect: number): { sx: number; sy: number; cw: number; ch: number } {
  if (sw / sh > aspect) {
    const cw = Math.round(sh * aspect);
    return { sx: Math.round((sw - cw) / 2), sy: 0, cw, ch: sh };
  }
  const ch = Math.round(sw / aspect);
  return { sx: 0, sy: Math.round((sh - ch) / 2), cw: sw, ch };
}

/** Fit inside a long edge without upscaling. */
export function fitLongEdge(w: number, h: number, longEdge: number): { w: number; h: number } {
  const scale = Math.min(1, longEdge / Math.max(w, h));
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

async function makeThumb(src: Source, sw: number, sh: number, mirror: boolean): Promise<Blob> {
  const { sx, sy, cw, ch } = centreCrop(sw, sh, PHOTO_ASPECT);
  const [c, ctx] = canvas(THUMB_W, THUMB_H);
  if (mirror) {
    ctx.translate(THUMB_W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, sx, sy, cw, ch, 0, 0, THUMB_W, THUMB_H);
  return encode(c, 0.72, 60_000);
}

/** Camera frame → 3:4 portrait crop (what the viewfinder showed), mirrored for selfies. */
export async function processCameraFrame(video: HTMLVideoElement, mirror: boolean): Promise<ProcessedPhoto> {
  const sw = video.videoWidth;
  const sh = video.videoHeight;
  const { sx, sy, cw, ch } = centreCrop(sw, sh, PHOTO_ASPECT);
  const { w, h } = fitLongEdge(cw, ch, FULL_LONG_EDGE);
  const [c, ctx] = canvas(w, h);
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, cw, ch, 0, 0, w, h);
  const [image, thumb] = await Promise.all([encode(c, 0.82), makeThumb(video, sw, sh, mirror)]);
  return { image, thumb, width: w, height: h };
}

/** Gallery upload → scaled (not cropped) full image + 3:4 thumbnail. EXIF rotation is applied. */
export async function processFile(file: Blob): Promise<ProcessedPhoto> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { w, h } = fitLongEdge(bmp.width, bmp.height, FULL_LONG_EDGE);
    const [c, ctx] = canvas(w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const [image, thumb] = await Promise.all([encode(c, 0.82), makeThumb(bmp, bmp.width, bmp.height, false)]);
    return { image, thumb, width: w, height: h };
  } finally {
    bmp.close();
  }
}

/** Draw-your-own image (demo seed) → full + thumb. */
export async function processCanvas(c: HTMLCanvasElement): Promise<ProcessedPhoto> {
  const [image, thumb] = await Promise.all([encode(c, 0.8), makeThumb(c, c.width, c.height, false)]);
  return { image, thumb, width: c.width, height: c.height };
}

// Object URLs: thumbnails can be keyed by photo id so Firestore snapshot recreations reuse
// one URL instead of leaking new blob: URLs; full images are LRU-cached by photo id.
const thumbUrls = new WeakMap<Blob, string>();
const keyedThumbs = new Map<string, { size: number; type: string; url: string }>();
export function blobUrl(blob: Blob, key?: string): string {
  if (key) {
    const hit = keyedThumbs.get(key);
    if (hit && hit.size === blob.size && hit.type === blob.type) return hit.url;
    if (hit) URL.revokeObjectURL(hit.url);
    const url = URL.createObjectURL(blob);
    keyedThumbs.set(key, { size: blob.size, type: blob.type, url });
    return url;
  }
  let url = thumbUrls.get(blob);
  if (!url) {
    url = URL.createObjectURL(blob);
    thumbUrls.set(blob, url);
  }
  return url;
}

const imageUrls = new Map<string, string>();
const MAX_CACHED_IMAGES = 16;
export function cacheImageUrl(id: string, blob: Blob): string {
  const existing = imageUrls.get(id);
  if (existing) return existing;
  const url = URL.createObjectURL(blob);
  imageUrls.set(id, url);
  if (imageUrls.size > MAX_CACHED_IMAGES) {
    const [oldId, oldUrl] = imageUrls.entries().next().value as [string, string];
    imageUrls.delete(oldId);
    URL.revokeObjectURL(oldUrl);
  }
  return url;
}
export const cachedImageUrl = (id: string) => imageUrls.get(id);
export function forgetImage(id: string) {
  const url = imageUrls.get(id);
  if (url) URL.revokeObjectURL(url);
  imageUrls.delete(id);
  const thumb = keyedThumbs.get(id);
  if (thumb) URL.revokeObjectURL(thumb.url);
  keyedThumbs.delete(id);
}

/** Shrink a photo for an AI request (JPEG, long edge ≤ 1280 px) and return base64. */
export async function imageForAi(file: Blob, longEdge = 1280): Promise<{ data: string; mimeType: string }> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { w, h } = fitLongEdge(bmp.width, bmp.height, longEdge);
    const [c, ctx] = canvas(w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await toBlob(c, 'image/jpeg', 0.85);
    const { blobToBase64 } = await import('./backup');
    return { data: await blobToBase64(blob), mimeType: 'image/jpeg' };
  } finally {
    bmp.close();
  }
}
