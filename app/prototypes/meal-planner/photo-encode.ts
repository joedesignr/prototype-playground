const MAX_EDGE = 1280;
const QUALITY = 0.8;

export type EncodedPhoto = { mediaType: "image/jpeg"; data: string };

type Decoded = { source: CanvasImageSource; width: number; height: number; close?: () => void };

function bytesToBase64(bytes: Uint8Array): string {
  // Small chunks: spreading a whole photo into String.fromCharCode blows the stack on iOS.
  let binary = "";
  const chunk = 0x2000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    let piece = "";
    for (let j = 0; j < slice.length; j++) piece += String.fromCharCode(slice[j]);
    binary += piece;
  }
  return btoa(binary);
}

function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This photo couldn't be read. Try another one."));
    };
    image.src = url;
  });
}

/** Decode a camera photo without holding the full-resolution bitmap. iOS HEIC uses the image element. */
async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
        resizeWidth: MAX_EDGE,
        resizeQuality: "medium",
      });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
      } catch {
        // Fall through to the image element, which decodes HEIC on iOS.
      }
    }
  }
  const image = await loadImage(file);
  return { source: image, width: image.naturalWidth, height: image.naturalHeight };
}

/** Downscales a camera photo to a ~1280px JPEG and returns its base64, keeping uploads small. */
export async function encodePhoto(file: File): Promise<EncodedPhoto> {
  if (file.size === 0) throw new Error("This photo couldn't be read. Try another one.");
  const decoded = await decode(file);
  const longEdge = Math.max(decoded.width, decoded.height);
  if (!longEdge) {
    decoded.close?.();
    throw new Error("This photo couldn't be read. Try another one.");
  }
  const scale = Math.min(1, MAX_EDGE / longEdge);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(decoded.width * scale));
  canvas.height = Math.max(1, Math.round(decoded.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    decoded.close?.();
    throw new Error("This photo couldn't be read. Try another one.");
  }
  context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
  decoded.close?.();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob) throw new Error("This photo couldn't be read. Try another one.");
  return { mediaType: "image/jpeg", data: bytesToBase64(new Uint8Array(await blob.arrayBuffer())) };
}
