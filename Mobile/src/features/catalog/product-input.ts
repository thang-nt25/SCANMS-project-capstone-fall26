import { z } from "zod";

export function normalizeVariantAttributes(name: string, values: Record<string, string>, primaryKey: string) {
  const attributes = Object.fromEntries(
    Object.entries(values).flatMap(([key, value]) => value.trim() ? [[key, value.trim()]] : []),
  );
  if (!attributes[primaryKey] && name.trim()) attributes[primaryKey] = name.trim();
  return attributes;
}

export function validEan13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  const sum = value
    .slice(0, 12)
    .split("")
    .reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
      0,
    );
  return (10 - (sum % 10)) % 10 === Number(value[12]);
}
const text = z.string().trim().min(1, "Cần điền trường bắt buộc.");
const dimension = z.coerce.number().int().min(1).max(150);
export const ProductInputSchema = z
  .object({
    storeId: z.string().uuid(),
    title: text,
    sku: text,
    categoryName: text,
    description: text,
    ingredients: text,
    origin: text,
    labelInfo: text,
    imageUrl: z.string().url(),
    subImages: z.array(z.string().url()).max(4),
    originProofLinks: z.array(z.string().url()),
    labelProofLinks: z.array(z.string().url()),
    originProofImages: z.array(z.string().url()).max(10).optional(),
    labelProofImages: z.array(z.string().url()).max(10).optional(),
    barcode: z
      .string()
      .refine(validEan13, "Barcode EAN-13 sai định dạng hoặc số kiểm tra."),
    packageWeight: z.coerce.number().int().min(1).max(30000),
    packageLength: dimension,
    packageWidth: dimension,
    packageHeight: dimension,
    price: z.coerce.number().positive(),
    floorPrice: z.coerce.number().positive("Nhập giá sàn chung lớn hơn 0."),
    stockQuantity: z.number().int().nonnegative(),
    isAffiliateEnabled: z.boolean(),
    sampleEnabled: z.boolean(),
    sampleQuota: z.number().int().nonnegative(),
    variants: z
      .array(
        z.object({
          name: text,
          sku: text,
          price: z.coerce.number().positive(),
          floorPrice: z.coerce.number().positive("Nhập giá sàn SKU lớn hơn 0."),
          stockQuantity: z.coerce.number().int().nonnegative(),
          imageUrl: z.string().url(),
          attributes: z.record(z.string(), z.string().trim().min(1)),
        }),
      )
      .min(1)
      .max(100),
  })
  .superRefine((input, context) => {
    if (input.floorPrice > input.price)
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Giá sàn chung không được cao hơn giá bán chung.", path: ["floorPrice"] });
    input.variants.forEach((variant, index) => {
      if (variant.floorPrice > variant.price)
        context.addIssue({ code: z.ZodIssueCode.custom, message: `Giá sàn SKU ${variant.sku} không được cao hơn giá bán.`, path: ["variants", index, "floorPrice"] });
    });
    if (input.originProofLinks.length + input.labelProofLinks.length + (input.originProofImages?.length || 0) + (input.labelProofImages?.length || 0) === 0)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Thêm ít nhất một link hoặc ảnh minh chứng nguồn gốc / nhãn mác.",
        path: ["originProofLinks"],
      });
    if (input.sampleEnabled && input.sampleQuota < 1)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Bật cấp mẫu cần có suất mẫu lớn hơn 0.",
        path: ["sampleQuota"],
      });
    if (
      new Set(input.variants.map((item) => item.sku.trim().toLowerCase()))
        .size !== input.variants.length
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "SKU phân loại không được trùng nhau.",
        path: ["variants"],
      });
  });
