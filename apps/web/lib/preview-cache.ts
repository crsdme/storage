import type { Attachment } from "../../../packages/contracts";

const previewCache = new Map<string, string>();
const inFlight = new Set<string>();
const MAX_PREVIEW_CACHE = 250;

export function getCachedPreview(key: string) {
  const hit = previewCache.get(key);
  if (!hit) return undefined;
  previewCache.delete(key);
  previewCache.set(key, hit);
  return hit;
}

export function setCachedPreview(key: string, url: string) {
  if (previewCache.has(key)) previewCache.delete(key);
  previewCache.set(key, url);
  while (previewCache.size > MAX_PREVIEW_CACHE) {
    const oldest = previewCache.keys().next().value;
    if (!oldest) break;
    const oldUrl = previewCache.get(oldest);
    previewCache.delete(oldest);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
  }
}

export function preloadGalleryImage(
  file: Attachment | undefined,
  token?: string,
) {
  if (!file || token === undefined || !file.hash || file.local) return;
  if (!/\.(png|jpe?g|gif|webp|avif|heic)$/i.test(file.name)) return;
  const key = "g:" + file.hash;
  if (previewCache.has(key) || inFlight.has(key)) return;
  inFlight.add(key);
  fetch("/preview/gallery/" + file.hash, {
    headers: { Authorization: "Bearer " + token },
  })
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      setCachedPreview(key, url);
      const img = new Image();
      img.decoding = "async";
      img.src = url;
    })
    .catch(() => {})
    .finally(() => {
      inFlight.delete(key);
    });
}
