import { z } from "zod";
import { required } from "../common/validation";
import type { Address } from "../customer/customer-contracts";
export const Sample = z.object({
  id: z.string(),
  status: z.string(),
  createdAt: z.string().optional(),
  contentType: z.string().nullish(),
  socialChannelId: z.string().nullish(),
  socialChannel: z
    .object({
      id: z.string(),
      channelName: z.string().nullish(),
      platformName: z.string(),
    })
    .nullish(),
  socialChannelNameSnapshot: z.string().nullish(),
  socialPlatformSnapshot: z.string().nullish(),
  productVariant: z.object({ id: z.string(), name: z.string() }).nullish(),
  ghnProvinceId: z.number().nullish(),
  ghnDistrictId: z.number().nullish(),
  ghnWardCode: z.string().nullish(),
  recipientName: z.string().nullish(),
  recipientPhone: z.string().nullish(),
  shippingAddress: z.string(),
  trackingNumber: z.string().nullish(),
  ghnOrderCode: z.string().nullish(),
  carrier: z.string().nullish(),
  deadlineAt: z.string().nullish(),
  revisionDeadlineAt: z.string().nullish(),
  videoRejectionReason: z.string().nullish(),
  appealReason: z.string().nullish(),
  videoUrl: z.string().nullish(),
  reviewVideoUrl: z.string().nullish(),
  shippingCharges: z
    .array(
      z.object({
        environment: z.string(),
        trackingNumber: z.string(),
        amount: z.union([z.string(), z.number()]).nullish(),
      }),
    )
    .optional(),
  collaboratorId: z.string(),
  rejectedReason: z.string().nullish(),
  deliveryIssueReason: z.string().nullish(),
  product: z.object({
    id: z.string(),
    title: z.string(),
    imageUrl: z.string().nullish(),
    store: z.object({ id: z.string().optional(), name: z.string() }),
  }),
  collaborator: z.object({ fullName: z.string() }).nullish(),
  videoAssets: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        urlOrContent: z.string(),
        status: z.string(),
        rejectionReason: z.string().nullish(),
      }),
    )
    .optional(),
});
export const Eligibility = z.object({
  canRequest: z.boolean(),
  kycVerified: z.boolean(),
  hasSocialChannel: z.boolean(),
  blockReason: z.string().nullish(),
  channels: z.array(
    z.object({
      id: z.string(),
      channelName: z.string(),
      platformName: z.string(),
    }),
  ),
});
export const SAMPLE_PHONE_ERROR = "Nhập số di động Việt Nam 10 chữ số hoặc dùng +84.";
export const SampleRecipientPhone = z.string().transform(value => {
  const phone = value.trim().replace(/[\s().-]/g, "");
  if (phone.startsWith("+84")) return `0${phone.slice(3)}`;
  if (phone.startsWith("84")) return `0${phone.slice(2)}`;
  return phone;
}).pipe(z.string().regex(/^0[35789]\d{8}$/, SAMPLE_PHONE_ERROR));

export function sampleDeliveryFromAddress(address: Partial<Address>) {
  const detail = address.detailAddress?.trim() ?? "";
  const parts = [detail, address.wardName?.trim(), address.districtName?.trim(), address.provinceName?.trim()];
  return {
    recipientName: address.fullName,
    recipientPhone: address.phoneNumber,
    shippingAddress: detail.length >= 5 && parts.every(Boolean) ? parts.join(", ") : "",
    ghnProvinceId: Number(address.provinceCode),
    ghnDistrictId: Number(address.districtCode),
    ghnWardCode: address.wardCode,
  };
}

export const CreateSample = z.object({
  productId: z.string().uuid(),
  productVariantId: z.string().uuid().optional(),
  recipientName: required.min(2).max(150),
  recipientPhone: SampleRecipientPhone,
  recipientPhoneConfirmed: z.literal(true),
  shippingAddress: required.min(10).max(500),
  ghnProvinceId: z.number().int().positive(),
  ghnDistrictId: z.number().int().positive(),
  ghnWardCode: required,
  socialChannelId: z.string().uuid(),
  contentType: required.max(500),
  termsAccepted: z.literal(true),
});
