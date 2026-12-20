CREATE TABLE IF NOT EXISTS product_unit_costs (
  product_id uuid PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id),
  amount numeric(15,2) NOT NULL CHECK (amount >= 0),
  recorded_by_id uuid NOT NULL REFERENCES users(id),
  recorded_at timestamptz(6) NOT NULL DEFAULT now()
);
