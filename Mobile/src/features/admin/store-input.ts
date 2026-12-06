import { z } from "zod";
const text = z.string().trim().min(1, "Bổ sung thông tin kho và nhãn hàng.");
export const StoreInput = z
  .object({
    name: z.string().trim().min(1, "Nhập tên nhãn hàng.").max(200, "Tên nhãn hàng tối đa 200 ký tự."),
    categoryName: z.string().trim().min(1, "Chọn ngành hàng cố định.").max(100),
    description: z.string().trim().max(1000),
    logoUrl: z.union([z.literal(""), z.string().url().startsWith("https://")]),
    contactName: z.string().trim().min(1, "Nhập tên người liên hệ kho.").max(150),
    contactPhone: z
      .string()
      .trim()
      .transform(value => value.replace(/[ ().-]/g, ""))
      .pipe(z.string().regex(/^(?:0|\+84)(?:[35789]\d{8}|2\d{9})$/, "Nhập số điện thoại kho hợp lệ.")),
    detailAddress: z.string().trim().min(1, "Nhập số nhà và đường của kho.").max(300),
    provinceCode: text.regex(/^\d+$/),
    provinceName: text,
    districtCode: text.regex(/^[1-9]\d*$/),
    districtName: text,
    wardCode: text,
    wardName: text,
  })
  .transform((input) => ({
    ...input,
    defaultCommissionRate: 10,
    ghnDistrictId: Number(input.districtCode),
    ghnWardCode: input.wardCode,
    warehouseAddress: [
      input.detailAddress,
      input.wardName,
      input.districtName,
      input.provinceName,
    ].join(", "),
  }));
