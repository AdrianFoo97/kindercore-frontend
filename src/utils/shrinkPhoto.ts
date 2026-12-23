// Shrinking a picked photo on the device before it's uploaded (phone photos are 3–8 MB; a
// couple of thousand pixels across is a few hundred KB and still sharp). Used by How-To
// Guide step photos, the profile photo and points-request photos.

/** JPEG quality for a shrunk photo — sharp enough to print, a fraction of the size. */
const JPEG_QUALITY = 0.85;

/** The size to draw a w×h photo at so its longest side is at most `max` — never enlarged. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Shrink a picked photo to `maxSide` as a JPEG. A white background goes under it first, so a
 * transparent PNG doesn't turn black. A GIF comes back as it is: drawn on a canvas, an
 * animated one would keep only its first frame.
 */
export async function shrinkPhoto(file: File, maxSide: number): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t prepare the photo.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob(
    b => (b ? resolve(b) : reject(new Error('Couldn’t prepare the photo.'))), 'image/jpeg', JPEG_QUALITY,
  ));
}

/** `shrinkPhoto` as a file to send: "IMG_1234.jpg", a JPEG — or the GIF, unchanged. */
export async function shrinkPhotoFile(file: File, maxSide: number): Promise<File> {
  const shrunk = await shrinkPhoto(file, maxSide);
  if (shrunk === file) return file;
  return new File([shrunk], `${file.name.replace(/\.[a-z0-9]+$/i, '')}.jpg`, { type: 'image/jpeg' });
}
