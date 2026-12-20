CREATE TABLE IF NOT EXISTS "matching_config_versions" (
  "revision" INTEGER PRIMARY KEY,
  "config" JSONB NOT NULL,
  "editor_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
