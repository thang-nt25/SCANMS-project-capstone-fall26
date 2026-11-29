import assert from "node:assert/strict";
import test from "node:test";
import { canShop, publicProductId, publicPurchaseMode } from "../src/features/catalog/public-shop-intent";

test("purchase intent can return to a known product and action after login", () => {
  const id = "550e8400-e29b-41d4-a716-446655440000";
  assert.equal(publicProductId(id), id);
  assert.equal(publicPurchaseMode("BUY_NOW"), "BUY_NOW");
  assert.equal(publicPurchaseMode("CART"), "CART");
  assert.equal(publicProductId("/account-settings"), "");
  assert.equal(publicProductId([id, id]), "");
  assert.equal(publicPurchaseMode("checkout"), undefined);
});

test("customers and collaborators can use shopping routes", () => {
  assert.equal(canShop("CUSTOMER"), true);
  assert.equal(canShop("COLLABORATOR"), true);
  assert.equal(canShop("SHOP_MANAGER"), false);
  assert.equal(canShop("SYSTEM_MANAGER"), false);
  assert.equal(canShop("SYSTEM_ADMIN"), false);
});
