import { z } from "zod";
import type { ImagePickerAsset } from "expo-image-picker";
import { File } from "expo-file-system";
import { api } from "./api";

export async function uploadImage(
  asset: ImagePickerAsset,
  cover = false,
): Promise<string> {
  if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024)
    throw new Error("Ảnh không được vượt quá 5 MB.");
  const form = new FormData();
  form.append("file", new File(asset.uri), asset.fileName || undefined);
  const response = await api.request(
    cover ? "/upload/product-cover" : "/upload/image?folder=scanms/products",
    { method: "POST", body: form, timeout: 45000 },
  );
  return z.object({ secureUrl: z.string().url() }).parse(response).secureUrl;
}
