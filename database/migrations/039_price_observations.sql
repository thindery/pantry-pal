-- PP-261: unit-price observations from confirmed receipt scans.
-- user_id is stored for dedupe and rate limits only; APIs must never return
-- other users' raw points or tie stores to other users.

CREATE TABLE IF NOT EXISTS price_observations (
    id BIGSERIAL PRIMARY KEY,
    product_key TEXT NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price > 0 AND unit_price < 100000),
    quantity NUMERIC(12, 3) NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 1000),
    unit TEXT NOT NULL DEFAULT 'units',
    store_name TEXT,
    store_zip TEXT,
    zip3 TEXT,
    observed_at TIMESTAMPTZ NOT NULL,
    user_id TEXT NOT NULL,
    receipt_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, receipt_hash, product_key)
);

CREATE INDEX IF NOT EXISTS idx_price_obs_product_observed
    ON price_observations (product_key, observed_at);

CREATE INDEX IF NOT EXISTS idx_price_obs_product_zip5
    ON price_observations (product_key, store_zip, observed_at);

CREATE INDEX IF NOT EXISTS idx_price_obs_product_zip3
    ON price_observations (product_key, zip3, observed_at);

CREATE INDEX IF NOT EXISTS idx_price_obs_user_created
    ON price_observations (user_id, created_at);
