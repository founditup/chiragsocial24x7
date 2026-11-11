import type { ImagePickerAsset } from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";

const MAX_COMMUNITY_BYTES = 640 * 1024;
const MAX_SIDE = 1400;

export async function prepareCommunityImage(asset: ImagePickerAsset): Promise<string> {
  if (!asset.uri) throw new Error("The selected photo could not be read.");
  let width = Math.min(asset.width || MAX_SIDE, MAX_SIDE);

  for (let sizeAttempt = 0; sizeAttempt < 4; sizeAttempt += 1) {
    for (const quality of [0.82, 0.7, 0.58, 0.46, 0.36]) {
      const result = await ImageManipulator.manipulateAsync(
        asset.uri,
        asset.width > width ? [{ resize: { width } }] : [],
        { compress: quality, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      if (result.base64 && Math.floor((result.base64.length * 3) / 4) <= MAX_COMMUNITY_BYTES) {
        return `data:image/jpeg;base64,${result.base64}`;
      }
    }
    width = Math.max(1, Math.floor(width * 0.72));
  }
  throw new Error("This photo is too large to post. Try a smaller image.");
}
