-- PP-262: optional account ZIP on the user profile (price history fallback).

CREATE TABLE IF NOT EXISTS user_profiles (
    user_id TEXT PRIMARY KEY,
    zip TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
