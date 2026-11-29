import assert from "node:assert/strict";
import test from "node:test";
import { CartSchema, replaceCartVariant } from "../src/features/customer/customer-contracts";

const productId = "550e8400-e29b-41d4-a716-446655440001";
const first = "550e8400-e29b-41d4-a716-446655440002";
const second = "550e8400-e29b-41d4-a716-446655440003";
const line = {
  cartItemId: "cart-a", productId, variantId: first, title: "Sản phẩm",
  price: 220000, quantity: 3, stockQuantity: 8, isActive: true,
  store: { id: "store-a", name: "Cửa hàng" },
  availableVariants: [{ id: second, name: "Mẫu B", isActive: true, stockQuantity: 4 }],
};

test("changing variants keeps other products and merges a matching variant within stock", () => {
  const other = { ...line, cartItemId: "cart-b", variantId: second, quantity: 2 };
  const unrelated = { ...line, cartItemId: "cart-c", productId: first, variantId: null };
  const { items } = CartSchema.parse({ items: [line, other, unrelated] });
  assert.deepEqual(replaceCartVariant(items, line.cartItemId, second), [
    { productId, variantId: second, quantity: 4 },
    { productId: first, quantity: 3 },
  ]);
});

test("changing variants leaves the source line in place when the target is unavailable", () => {
  const { items } = CartSchema.parse({ items: [
    line, { ...line, cartItemId: "cart-b", variantId: second, quantity: 4 },
  ] });
  assert.throws(() => replaceCartVariant(items, line.cartItemId, second), /đã đủ số lượng/);
  assert.throws(() => replaceCartVariant(items, line.cartItemId, first), /không còn hàng/);
  assert.equal(items[0].variantId, first);
});
