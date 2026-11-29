import assert from "node:assert/strict";
import test from "node:test";
import { ProductInputSchema } from "../src/features/catalog/product-input";

const product = {
  storeId: "11111111-1111-4111-8111-111111111111",
  title: "Sản phẩm Shop",
  sku: "SHOP-1",
  categoryName: "Chăm sóc da",
  description: "Mô tả sản phẩm",
  ingredients: "Thành phần",
  origin: "Việt Nam",
  labelInfo: "Nhãn hàng",
  imageUrl: "https://example.com/product.jpg",
  subImages: [],
  originProofLinks: ["https://example.com/proof.jpg"],
  labelProofLinks: [],
  barcode: "4006381333931",
  packageWeight: "100",
  packageLength: "10",
  packageWidth: "10",
  packageHeight: "10",
  price: "200000",
  floorPrice: "140000",
  stockQuantity: 5,
  isAffiliateEnabled: true,
  sampleEnabled: false,
  sampleQuota: 0,
  variants: [{ name: "Tiêu chuẩn", sku: "SHOP-1-S", price: "200000", floorPrice: "150000", stockQuantity: "5", imageUrl: "https://example.com/product.jpg", attributes: { size: "S" } }],
};

test("Shop can submit valid product and SKU floor prices", () => {
  const parsed = ProductInputSchema.parse(product);
  assert.equal(parsed.floorPrice, 140000);
  assert.equal(parsed.variants[0].floorPrice, 150000);
});

test("Shop cannot leave floor prices empty or higher than selling price", () => {
  for (const floorPrice of ["", "210000"]) {
    assert.equal(ProductInputSchema.safeParse({ ...product, floorPrice }).success, false);
    assert.equal(ProductInputSchema.safeParse({ ...product, variants: [{ ...product.variants[0], floorPrice }] }).success, false);
  }
});
