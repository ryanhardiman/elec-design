// Convert any browser-readable image (PNG, JPEG, SVG, WebP…) to a PNG data URL, scaled to fit maxPx.
export function toPngDataUrl(src: string, maxPx = 600): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth || maxPx;
      const h0 = img.naturalHeight || maxPx / 2;
      const k = Math.min(1, maxPx / Math.max(w0, h0));
      const c = document.createElement('canvas');
      c.width = Math.round(w0 * k);
      c.height = Math.round(h0 * k);
      const g = c.getContext('2d');
      if (!g) return reject(new Error('no canvas'));
      g.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Could not read the image'));
    img.src = src;
  });
}
