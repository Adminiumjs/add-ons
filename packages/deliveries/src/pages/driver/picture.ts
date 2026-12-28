/**
 * A PICTURE, MADE SMALL ON THE PHONE. Drawn anew, it carries no place and no
 * camera in it any more, and a photo of six megabytes goes over one bar of
 * signal as a few hundred kilobytes.
 */
const SIDE = 1600;

export async function shrink(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('no picture'));
      image.src = url;
    });
    const scale = Math.min(1, SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const pen = canvas.getContext('2d');
    if (pen === null) throw new Error('no canvas');
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await blobOf(canvas, 'image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const blobOf = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob === null ? reject(new Error('no picture')) : resolve(blob)), type, quality));
