import { useState } from "react";
import { z } from "zod";
import { Button, Caption, ErrorNotice, Field } from "../../components/ui";
import type { Order } from "../../types/contracts";
import { useMobileNavigation } from "../../navigation/router";
import {
  Choice,
  Evidence,
  Sheet,
  https,
  required,
  useCommand,
} from "../common/shared";
import { MediaPicker } from "../common/MediaPicker";
import { ImageUploadField } from "../common/ImageUploadField";
import { SelectField } from "../common/SelectField";
import { validateInput } from "../../utils/validate-input";
import { CancelOrderSheet } from "./CancelOrderSheet";
import { orderPayment } from "./order-presentation";
import { mayRequestItemReturn, remainingReturnItems } from './return-availability';
const ReturnInput = z.object({
  reason: z.enum(["DAMAGED", "WRONG_ITEM", "EXPIRED", "OTHER"]),
  details: z.string().trim().max(1000),
  imageUrls: z.array(https).min(1, "Thêm ít nhất một ảnh bằng chứng.").max(5),
  unboxingVideoUrl: https,
  items: z.array(z.object({ orderItemId: z.string(), quantity: z.number().int().min(1) })).min(1, 'Chọn ít nhất một sản phẩm cần đổi trả.'),
});
const ReviewInput = z.object({
  productId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: required.min(10).max(1000),
  images: z.array(https).max(5),
});
export function CustomerOrderActions({ order }: { order: Order }) {
  const [mode, setMode] = useState<"cancel" | "review" | "return" | null>(null),
    command = useCommand(),
    navigation = useMobileNavigation();
  const [reason, setReason] = useState("DAMAGED"),
    [details, setDetails] = useState(""),
    [images, setImages] = useState<string[]>([]),
    [video, setVideo] = useState("");
  const [uploading, setUploading] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});
  const availableReturns = remainingReturnItems(order);
  const returnCases = order.returnRequests?.length ? order.returnRequests : order.returnRequest ? [order.returnRequest] : [];
  const mediaBusy = command.busy || uploading;
  const [productId, setProductId] = useState(""),
    [rating, setRating] = useState("5");
  const reviewed = new Set(
    order.productReviews?.map((review) => review.productId) || [],
  );
  const reviewable = [
    ...new Map(
      (order.orderItems || [])
        .filter(
          (item) =>
            (item.productId || item.product?.id) &&
            !reviewed.has(item.productId || item.product!.id!),
        )
        .map((item) => [
          item.productId || item.product!.id!,
          {
            value: item.productId || item.product!.id!,
            label: item.product?.title || "Sản phẩm",
          },
        ]),
    ).values(),
  ];
  const open = (value: typeof mode) => {
    command.clearError();
    setDetails("");
    setImages([]);
    setVideo("");
    setProductId("");
    setReturnQuantities({});
    setMode(value);
  };
  return (
    <>
      {order.status === "PENDING" && (
        <Button title="Hủy đơn hàng" secondary onPress={() => open("cancel")} />
      )}
      {order.status === "COMPLETED" && (
        <Button
          title={
            reviewable.length ? "Viết đánh giá" : "Đã đánh giá các sản phẩm"
          }
          disabled={!reviewable.length}
          secondary
          onPress={() => open("review")}
        />
      )}
      {returnCases.map((request, index) => (
        <Button
          key={request.id}
          title={returnCases.length > 1 ? `Hồ sơ đổi trả ${index + 1}` : 'Xem hồ sơ đổi trả'}
          secondary
          onPress={() =>
            navigation.navigate("Business", {
              feature: "returns",
              id: request.id,
            })
          }
        />
      ))}
      {mayRequestItemReturn(order) && (
          <Button
            title={returnCases.length ? 'Đổi trả sản phẩm còn lại' : 'Yêu cầu trả hàng/hoàn tiền'}
            secondary
            onPress={() => open("return")}
          />
      )}
      {mode === "cancel" && (
        <CancelOrderSheet
          paid={orderPayment(order).status === "PAID"}
          submit={(body) =>
            command.execute(
              `/customer/orders/${order.id}/cancel`,
              "POST",
              body,
              () => setMode(null),
            )
          }
          busy={command.busy}
          error={command.error}
          close={() => setMode(null)}
        />
      )}
      {(mode === "review" || mode === "return") && (
        <Sheet
          title={mode === "review" ? "Đánh giá sản phẩm" : "Yêu cầu đổi trả"}
          close={() => {
            if (!mediaBusy) setMode(null);
          }}
        >
          {mode === 'return' && <>
            <Caption>Nhập số lượng cần đổi trả cho từng món, để 0 nếu không chọn. Phần đang xử lý hoặc đã hoàn tất không thể gửi trùng.</Caption>
            {availableReturns.filter(item => item.remaining > 0).map(item => <Field key={item.id}
              label={`${item.product?.title || 'Sản phẩm'} · còn ${item.remaining}`}
              value={returnQuantities[item.id] || ''} placeholder="0" keyboardType="number-pad" editable={!mediaBusy}
              onChangeText={value => setReturnQuantities(current => ({ ...current, [item.id]: value.replace(/\D/g, '') }))} />)}
          </>}
          {mode === "review" ? (
            <>
              <SelectField
                label="Sản phẩm đánh giá"
                value={productId}
                onChange={setProductId}
                disabled={command.busy}
                options={reviewable}
              />
              <Choice
                label="Số sao"
                value={rating}
                options={[1, 2, 3, 4, 5].map((value) => ({
                  value: String(value),
                  label: `${value} ★`,
                }))}
                onChange={setRating}
                disabled={command.busy}
              />
            </>
          ) : (
            <Choice
              label="Lý do trả hàng"
              value={reason}
              onChange={setReason}
              disabled={command.busy}
              options={[
                { value: "DAMAGED", label: "Hàng hư hỏng" },
                { value: "WRONG_ITEM", label: "Giao sai hàng" },
                { value: "EXPIRED", label: "Hết hạn" },
                { value: "OTHER", label: "Khác" },
              ]}
            />
          )}
          <Field
            label={
              mode === "review" ? "Nhận xét (10–1000 ký tự)" : "Mô tả vấn đề"
            }
            value={details}
            onChangeText={setDetails}
            multiline
            maxLength={1000}
            editable={!command.busy}
          />
          {images.map((url, index) => (
            <ImageUploadField
              key={`image-${index}`}
              label={`Ảnh ${mode === "review" ? "đánh giá" : "bằng chứng"} ${index + 1}`}
              url={url}
              disabled={mediaBusy}
              onBusyChange={setUploading}
              onUploaded={(replacement) => setImages((old) => old.map((image, at) => at === index ? replacement : image))}
              onRemove={() => setImages((old) => old.filter((_, at) => at !== index))}
            />
          ))}
          {images.length < 5 && (
            <ImageUploadField
              label={mode === "review" ? "Thêm ảnh đánh giá" : "Thêm ảnh bằng chứng"}
              disabled={mediaBusy}
              onBusyChange={setUploading}
              onUploaded={(url) =>
                setImages((old) => [...old, url].slice(0, 5))
              }
            />
          )}
          {mode === "return" && (
            <>
              <Caption>
                Ảnh bằng chứng và video mở hộp là bắt buộc. Hệ thống kiểm tra
                hạn đổi trả 14 ngày.
              </Caption>
              <MediaPicker
                label={video ? "Đổi video mở hộp" : "Tải video mở hộp"}
                video
                disabled={mediaBusy}
                onBusyChange={setUploading}
                onUploaded={setVideo}
              />
              {video && <Evidence urls={[video]} />}
            </>
          )}
          <ErrorNotice error={command.error} />
          <Button
            title="Gửi yêu cầu"
            loading={command.busy}
            disabled={uploading}
            onPress={() =>
              void command.execute(
                `/customer/orders/${order.id}/${mode === "review" ? "reviews" : "return-request"}`,
                "POST",
                () =>
                  mode === "review"
                    ? validateInput(ReviewInput, {
                        productId,
                        rating: Number(rating),
                        comment: details,
                        images,
                      })
                    : validateInput(ReturnInput, {
                        reason,
                        details,
                        imageUrls: images,
                        unboxingVideoUrl: video,
                        items: availableReturns.filter(item => Number(returnQuantities[item.id]) > 0).map(item => {
                          const quantity = Number(returnQuantities[item.id]);
                          if (quantity > item.remaining) throw new Error('Số lượng đổi trả vượt phần còn lại của sản phẩm.');
                          return { orderItemId: item.id, quantity };
                        }),
                      }),
                () => setMode(null),
              )
            }
          />
        </Sheet>
      )}
    </>
  );
}
