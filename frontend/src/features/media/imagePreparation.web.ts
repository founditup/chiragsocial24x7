import type { ImagePickerAsset } from "expo-image-picker";

const MAX_COMMUNITY_BYTES = 640 * 1024;
const MAX_SIDE = 1400;

export async function prepareCommunityImage(asset: ImagePickerAsset): Promise<string> {
  const source = await fetch(asset.uri).then((response) => {
    if (!response.ok) throw new Error("The selected photo could not be read.");
    return response.blob();
  });
  const image = await loadImage(source);
  let scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));

  for (let sizeAttempt = 0; sizeAttempt < 4; sizeAttempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The selected photo could not be prepared.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.82, 0.7, 0.58, 0.46, 0.36]) {
      const blob = await canvasBlob(canvas, quality);
      if (blob.size <= MAX_COMMUNITY_BYTES) return blobDataUrl(blob);
    }
    scale *= 0.72;
  }
  throw new Error("This photo is too large to post. Try a smaller image.");
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("The selected photo is not a supported image."));
    };
    image.src = objectUrl;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error("The selected photo could not be prepared.")),
    "image/jpeg",
    quality,
  ));
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error("The selected photo could not be prepared."));
    reader.readAsDataURL(blob);
  });
}
