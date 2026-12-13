ALTER TABLE "stores"
  ADD COLUMN "shop_approval_max_rate" DECIMAL(5,2) NOT NULL DEFAULT 16.00,
  ADD COLUMN "admin_ceiling_rate" DECIMAL(5,2) NOT NULL DEFAULT 25.00,
  ADD COLUMN "commission_policy_version" INTEGER NOT NULL DEFAULT 1;

-- Only the four known in-house brands receive the proposed starting policy.
-- Other stores retain their previous limits until an Admin configures them.
UPDATE "stores" SET "default_commission_rate" = 12, "shop_approval_max_rate" = 18, "admin_ceiling_rate" = 25
  WHERE "slug" IN ('sora-skin', 'seed-sora-skin');
UPDATE "stores" SET "default_commission_rate" = 8, "shop_approval_max_rate" = 13, "admin_ceiling_rate" = 18
  WHERE "slug" IN ('aura-apparel', 'seed-aura-apparel');
UPDATE "stores" SET "default_commission_rate" = 10, "shop_approval_max_rate" = 15, "admin_ceiling_rate" = 20
  WHERE "slug" IN ('greenbio', 'seed-greenbio');
UPDATE "stores" SET "default_commission_rate" = 4, "shop_approval_max_rate" = 7, "admin_ceiling_rate" = 10
  WHERE "slug" IN ('lumiere-living', 'seed-lumiere-living');

ALTER TABLE "collaborator_tiers"
  ADD COLUMN "code" VARCHAR(20),
  ADD COLUMN "commission_multiplier" DECIMAL(5,2) NOT NULL DEFAULT 1.00,
  ADD COLUMN "maintenance_ratio" DECIMAL(4,2) NOT NULL DEFAULT 0.60,
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now();

UPDATE "collaborator_tiers" SET
  "code" = CASE
    WHEN lower("name") LIKE '%diamond%' OR lower("name") LIKE '%kim cương%' THEN 'DIAMOND'
    WHEN lower("name") LIKE '%gold%' OR lower("name") LIKE '%vàng%' THEN 'GOLD'
    WHEN lower("name") LIKE '%silver%' OR lower("name") LIKE '%bạc%' THEN 'SILVER'
    ELSE 'BRONZE' END,
  "commission_multiplier" = CASE
    WHEN lower("name") LIKE '%diamond%' OR lower("name") LIKE '%kim cương%' THEN 1.25
    WHEN lower("name") LIKE '%gold%' OR lower("name") LIKE '%vàng%' THEN 1.16
    WHEN lower("name") LIKE '%silver%' OR lower("name") LIKE '%bạc%' THEN 1.08
    ELSE 1.00 END;

ALTER TABLE "order_items"
  ADD COLUMN "standard_commission_rate" DECIMAL(5,2),
  ADD COLUMN "tier_code_snapshot" VARCHAR(20),
  ADD COLUMN "tier_multiplier_snapshot" DECIMAL(5,2);

ALTER TABLE "stores" ADD CONSTRAINT "store_deal_rate_bounds"
  CHECK ("shop_approval_max_rate" >= 0 AND "admin_ceiling_rate" >= "shop_approval_max_rate"
    AND "admin_ceiling_rate" <= 25);
ALTER TABLE "collaborator_tiers" ADD CONSTRAINT "tier_multiplier_bounds"
  CHECK ("commission_multiplier" >= 1 AND "commission_multiplier" <= 2
    AND "maintenance_ratio" >= 0 AND "maintenance_ratio" <= 1);
