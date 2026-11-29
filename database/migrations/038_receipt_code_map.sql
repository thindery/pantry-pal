-- PP-259: cache receipt-printed product codes to a canonical UPC, per store.

CREATE TABLE IF NOT EXISTS receipt_code_map (
    store_key TEXT NOT NULL,
    printed_code TEXT NOT NULL,
    upc TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (store_key, printed_code)
);

CREATE INDEX IF NOT EXISTS idx_receipt_code_map_upc ON receipt_code_map (upc);
CREATE INDEX IF NOT EXISTS idx_receipt_code_map_printed ON receipt_code_map (printed_code);
