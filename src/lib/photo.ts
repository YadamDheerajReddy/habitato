export type Encoded = { blob: Blob; width: number; height: number };

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Draws a picture onto a new canvas. Only the pixels survive: the place, time and phone model it was taken with do not. */
export async function redraw(image: ImageBitmap, area: { x: number; y: number; w: number; h: number }, longest: number, maxBytes: number): Promise<Encoded> {
  const scale = Math.min(1, longest / Math.max(area.w, area.h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(area.w * scale));
  canvas.height = Math.max(1, Math.round(area.h * scale));
  canvas.getContext("2d")!.drawImage(image, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.82, 0.65, 0.45, 0.25]) {
    // iPhones cannot write WebP and quietly answer with a PNG instead.
    const webp = await toBlob(canvas, "image/webp", quality);
    const blob = webp?.type === "image/webp" ? webp : await toBlob(canvas, "image/jpeg", quality);
    if (blob && blob.size <= maxBytes) return { blob, width: canvas.width, height: canvas.height };
  }
  throw new Error("Could not make this photo small enough");
}

export const extensionOf = (blob: Blob) => (blob.type === "image/webp" ? "webp" : "jpg");

export type Shrunk = { photo: Encoded; thumb: Encoded };

/** A photo of at most 1600 px and 1 MB, and a thumbnail for pages that show many. */
export async function shrinkPhoto(file: Blob): Promise<Shrunk> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const area = { x: 0, y: 0, w: image.width, h: image.height };
    return { photo: await redraw(image, area, 1600, 1_000_000), thumb: await redraw(image, area, 480, 100_000) };
  } finally {
    image.close();
  }
}
