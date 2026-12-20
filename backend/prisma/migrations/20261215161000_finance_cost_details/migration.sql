CREATE TABLE IF NOT EXISTS finance_cost_details (
  entry_id uuid PRIMARY KEY REFERENCES finance_cost_entries(id) ON DELETE CASCADE,
  lines jsonb NOT NULL,
  file_name varchar(255),
  file_type varchar(64),
  file_data bytea CHECK (octet_length(file_data) <= 5242880)
);
