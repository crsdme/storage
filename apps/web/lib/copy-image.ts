function imageToPngBlob(img: HTMLImageElement): Promise<Blob> {
  if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return Promise.reject(Error("Image not ready"));
  }
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(Error("Canvas unavailable"));
  ctx.drawImage(img, 0, 0);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(Error("PNG encoding failed"));
    }, "image/png");
  });
}

export async function copyImageElement(img: HTMLImageElement): Promise<void> {
  const blob = await imageToPngBlob(img);
  if (window.storageDesktop?.copyImage) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await window.storageDesktop.copyImage(bytes);
    return;
  }
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === "undefined"
  ) {
    throw Error("Clipboard unavailable");
  }
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
