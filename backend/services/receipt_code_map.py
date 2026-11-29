"""Per-store cache of receipt-printed codes → canonical UPC."""

from __future__ import annotations

import logging
import re
from typing import Optional

from database.db import db_connection

logger = logging.getLogger("pantry.receipt_code_map")

_STORE_KEY = re.compile(r"[^a-z0-9]+")


def normalize_store_key(store: str | None) -> str:
    return _STORE_KEY.sub(" ", (store or "").lower()).strip()


def get_mapped_upc(store: str | None, printed_code: str) -> Optional[str]:
    digits = "".join(c for c in (printed_code or "") if c.isdigit())
    if not digits:
        return None
    store_key = normalize_store_key(store)
    try:
        with db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT upc FROM receipt_code_map
                    WHERE printed_code = %s
                      AND store_key IN (%s, '')
                    ORDER BY (store_key = %s) DESC
                    LIMIT 1
                    """,
                    (digits, store_key, store_key),
                )
                row = cur.fetchone()
                return str(row["upc"]) if row and row.get("upc") else None
    except Exception:
        logger.warning("receipt_code_map lookup failed", exc_info=True)
        return None


def save_code_mapping(store: str | None, printed_code: str, upc: str) -> None:
    digits = "".join(c for c in (printed_code or "") if c.isdigit())
    canonical = "".join(c for c in (upc or "") if c.isdigit())
    if not digits or not canonical:
        return
    store_key = normalize_store_key(store)
    try:
        with db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO receipt_code_map (store_key, printed_code, upc, updated_at)
                    VALUES (%s, %s, %s, NOW())
                    ON CONFLICT (store_key, printed_code) DO UPDATE SET
                        upc = EXCLUDED.upc,
                        updated_at = NOW()
                    """,
                    (store_key, digits, canonical),
                )
    except Exception:
        logger.warning("receipt_code_map save failed", exc_info=True)
