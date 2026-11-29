import { z } from "zod";
import { amount, required } from "../common/validation";
export const AddressSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  phoneNumber: z.string(),
  provinceCode: z.string().nullish(),
  provinceName: z.string(),
  districtCode: z.string().nullish(),
  districtName: z.string(),
  wardCode: z.string().nullish(),
  wardName: z.string(),
  detailAddress: z.string(),
  isDefault: z.boolean(),
  latitude: z.coerce.number().min(-90).max(90).nullish(),
  longitude: z.coerce.number().min(-180).max(180).nullish(),
});
export type Address = z.infer<typeof AddressSchema>;
export const AddressInput = AddressSchema.omit({ id: true }).extend({
  fullName: required.max(150),
  phoneNumber: z.string().regex(/^\+?\d{9,15}$/, "Số điện thoại không hợp lệ."),
  provinceCode: required,
  districtCode: required,
  wardCode: required,
  detailAddress: required.max(500),
}).refine(value => (value.latitude == null) === (value.longitude == null), { message: "Cần đủ vĩ độ và kinh độ.", path: ["latitude"] });
export const CartItemSchema = z.object({
  cartItemId: z.string(),
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullish(),
  variantName: z.string().nullish(),
  title: z.string(),
  imageUrl: z.string().nullish(),
  price: amount,
  quantity: z.number().int(),
  stockQuantity: z.number(),
  isActive: z.boolean(),
  store: z.object({ id: z.string(), name: z.string() }),
  availableVariants: z.array(z.object({
    id: z.string().uuid(),
    name: z.string(),
    stockQuantity: z.number(),
    isActive: z.boolean(),
  })).nullish(),
});
export const CartSchema = z.object({
  items: z.array(CartItemSchema),
  warnings: z.array(z.string()).optional(),
});
export type CartItem = z.infer<typeof CartItemSchema>;
export function replaceCartVariant(items: CartItem[], cartItemId: string, variantId: string) {
  const current = items.find((item) => item.cartItemId === cartItemId);
  if (!current) throw new Error("Sản phẩm không còn trong giỏ hàng.");

  const variant = current.availableVariants?.find((item) => item.id === variantId);
  if (!variant?.isActive || variant.stockQuantity < 1)
    throw new Error("Phân loại này hiện không còn hàng.");

  const otherItems = items.filter((item) => item.cartItemId !== cartItemId);
  const existing = otherItems.find((item) => item.productId === current.productId && item.variantId === variantId);
  const available = Math.max(0, Math.min(999, variant.stockQuantity) - (existing?.quantity ?? 0));
  if (available === 0) throw new Error("Phân loại này đã đủ số lượng có thể mua trong giỏ.");

  return addCartLine(otherItems, current.productId, variantId, Math.min(current.quantity, available));
}
export function addCartLine(
  items: CartItem[],
  productId: string,
  variantId: string | undefined,
  quantity: number,
) {
  const match = items.find(
    (item) =>
      item.productId === productId &&
      (item.variantId || undefined) === variantId,
  );
  const rows = items.map((item) => ({
    productId: item.productId,
    ...(item.variantId ? { variantId: item.variantId } : {}),
    quantity: item.quantity,
  }));
  if (match) rows[items.indexOf(match)].quantity += quantity;
  else rows.push({ productId, ...(variantId ? { variantId } : {}), quantity });
  return z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().optional(),
        quantity: z.number().int().min(1).max(999),
      }),
    )
    .max(100)
    .parse(rows);
}
