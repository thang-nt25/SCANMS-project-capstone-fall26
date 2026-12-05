ALTER TABLE "payout_requests"
ADD COLUMN "operating_fee_amount" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
ADD CONSTRAINT "payout_operating_fee_consistent" CHECK (
  "operating_fee_amount" = 0 OR (
    "operating_fee_amount" > 0 AND "tax_amount" = 0
    AND "operating_fee_amount" = ROUND("amount" * 0.10, CASE WHEN "amount" = TRUNC("amount") THEN 0 ELSE 2 END)
    AND "net_amount" + "operating_fee_amount" = "amount"
  )
);
