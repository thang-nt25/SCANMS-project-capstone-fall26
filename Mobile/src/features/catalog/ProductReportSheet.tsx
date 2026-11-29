import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption, ErrorNotice, Field } from "../../components/ui";
import { useOperation } from "../../hooks/useOperation";
import { api } from "../../services/api";
import { useSuccessToast } from "../../components/SuccessToast";
import { filePart } from "../common/MediaPicker";
import { SelectField } from "../common/SelectField";

export const reportReasons = [
  { value: "WRONG_IMAGE", label: "Hình ảnh sai sản phẩm" },
  { value: "MISLEADING_INFORMATION", label: "Thông tin gây hiểu nhầm" },
  { value: "SUSPECTED_COUNTERFEIT", label: "Nghi hàng giả" },
  { value: "OTHER", label: "Khác" },
];

export function ProductReportSheet({ productId, variantId, title, close }: {
  productId: string; variantId?: string; title: string; close(): void;
}) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [image, setImage] = useState<ImagePicker.ImagePickerAsset>();
  const [video, setVideo] = useState<ImagePicker.ImagePickerAsset>();
  const operation = useOperation();
  const success = useSuccessToast();
  const needsImage = reason === "WRONG_IMAGE" || reason === "SUSPECTED_COUNTERFEIT";
  const needsDetails = reason === "OTHER" || reason === "SUSPECTED_COUNTERFEIT";
  const pick = (isVideo: boolean) => void operation.run(async () => {
    const selection = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: isVideo ? ["videos"] : ["images"],
      quality: 1,
    });
    if (selection.canceled) return;
    const asset = selection.assets[0];
    const limit = isVideo ? 10 : 5;
    if (!asset.fileSize || asset.fileSize > limit * 1024 * 1024)
      throw new Error(`Chọn tệp có dung lượng tối đa ${limit} MB.`);
    if (isVideo) {
      if (asset.mimeType !== "video/mp4" && !(asset.mimeType == null && /\.mp4$/i.test(asset.fileName ?? asset.uri)))
        throw new Error("Chỉ chấp nhận video MP4.");
      setVideo(asset);
    } else {
      if (asset.mimeType && !["image/jpeg", "image/png", "image/webp"].includes(asset.mimeType))
        throw new Error("Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.");
      setImage(asset);
    }
  });
  const send = () => void operation.run(async () => {
    if (!reason || (needsImage && !image) || (needsDetails && !details.trim())) return;
    const body = new FormData();
    body.append("reason", reason);
    if (variantId) body.append("variantId", variantId);
    if (details.trim()) body.append("details", details.trim());
    if (image) body.append("evidence", filePart(image));
    if (video) body.append("evidenceVideo", filePart(video));
    await api.request(`/product-reports/products/${encodeURIComponent(productId)}`, {
      method: "POST", body, timeout: 60000,
    });
    success("Đã gửi báo cáo sản phẩm");
    close();
  });
  return <BottomSheet title="Báo cáo sản phẩm" close={() => { if (!operation.busy) close(); }}>
    <Caption>{title}</Caption>
    <SelectField label="Lý do" value={reason} options={reportReasons} onChange={setReason} />
    <Field label={needsDetails ? "Ghi chú *" : "Ghi chú · Tùy chọn"} multiline value={details} onChangeText={setDetails} maxLength={1000} editable={!operation.busy} />
    <Button title={image ? "Đổi ảnh" : "Chọn ảnh"} onPress={() => pick(false)} secondary disabled={operation.busy} />
    <Caption>{image?.fileName || (image ? "Đã chọn ảnh" : `JPG, PNG, WebP · Tối đa 5 MB${needsImage ? " · Bắt buộc" : ""}`)}</Caption>
    {image && <Button title="Bỏ ảnh" soft onPress={() => setImage(undefined)} disabled={operation.busy} />}
    <Button title={video ? "Đổi video" : "Chọn video"} onPress={() => pick(true)} secondary disabled={operation.busy} />
    <Caption>{video?.fileName || (video ? "Đã chọn video" : "MP4 · Tùy chọn · Tối đa 10 MB")}</Caption>
    {video && <Button title="Bỏ video" soft onPress={() => setVideo(undefined)} disabled={operation.busy} />}
    <ErrorNotice error={operation.error} />
    <Button title="Gửi báo cáo" onPress={send} loading={operation.busy} disabled={!reason || (needsImage && !image) || (needsDetails && !details.trim())} />
  </BottomSheet>;
}
