import { z } from "zod";
import type { ImagePickerAsset } from "expo-image-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { api } from "./api";

export async function appendPickedMedia(
  form: FormData,
  field: string,
  asset: ImagePickerAsset,
  maxBytes?: number,
): Promise<void> {
  // Expo 58 serializes File and Blob parts in multipart requests.
  const file = Platform.OS === "web"
    ? asset.file ?? await (await fetch(asset.uri)).blob()
    : new File(asset.uri);
  if (!file.size) throw new Error("Không đọc được tệp đã chọn.");
  if (maxBytes != null && file.size > maxBytes) {
    throw new Error(`Chọn tệp có kích thước tối đa ${maxBytes / (1024 * 1024)} MB.`);
  }
  const name = asset.fileName || (file instanceof File ? file.name : "") ||
    (asset.type === "video" ? "video.mp4" : "photo.jpg");
  form.append(field, file, name);
}

export async function uploadImage(
  asset: ImagePickerAsset,
  cover = false,
): Promise<string> {
  const form = new FormData();
  await appendPickedMedia(form, "file", asset, 5 * 1024 * 1024);
  const response = await api.request(
    cover ? "/upload/product-cover" : "/upload/image?folder=scanms/products",
    { method: "POST", body: form, timeout: 45000 },
  );
  return z.object({ secureUrl: z.string().url() }).parse(response).secureUrl;
}
