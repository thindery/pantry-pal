"""PP-261: receipt unit-price observations, aggregates, and 'good price' badges."""

from __future__ import annotations

import hashlib
import math
import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Iterable, Optional

from database.db import db_connection
from backend.services import barcode_service, plu_service
from backend.services.weekly_ads import normalize_zip

K_ANON_USERS = 3
P10_MIN_OBSERVATIONS = 5
GREAT_DISCOUNT = 0.15
MAX_RECEIPTS_PER_DAY = 20
MAX_OBSERVATIONS_PER_DAY = 200
HISTORY_DAYS = 365
BADGE_DAYS = 90

_ZIP_IN_ADDRESS = re.compile(r"\b[A-Za-z]{2}\s+(\d{5})(?:-\d{4})?\b")
_ZIP_BARE = re.compile(r"\b(\d{5})(?:-\d{4})?\b")
_PRICE_PER_LB = re.compile(
    r"(?:@\s*)?\$?\s*(\d+\.\d{2})\s*/\s*(?:lb|lbs|pound|pounds)\b",
    re.I,
)
_LB_UNIT = re.compile(r"^(?:lb|lbs|pound|pounds)$", re.I)

# Dates commonly printed on US grocery receipts.
_DATE_PATTERNS = [
    re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b"),
    re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{2})\b"),
    re.compile(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b"),
    re.compile(
        r"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
        r"Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|"
        r"Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\b",
        re.I,
    ),
    re.compile(
        r"\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|"
        r"Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|"
        r"Nov(?:ember)?|Dec(?:ember)?)\s+(\d{2,4})\b",
        re.I,
    ),
]
_MONTHS = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9, "oct": 10,
    "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}


def _money(value: Any) -> Optional[float]:
    if isinstance(value, bool):
        return None
    if isinstance(value, Decimal):
        value = float(value)
    if isinstance(value, (int, float)):
        amount = float(value)
    elif isinstance(value, str):
        try:
            amount = float(value.replace("$", "").replace(",", "").strip())
        except ValueError:
            return None
    else:
        return None
    if not math.isfinite(amount) or amount <= 0 or amount >= 100000:
        return None
    return round(amount, 2)


def _qty(value: Any) -> float:
    amount = _money(value)
    if amount is None or amount > 1000:
        return 1.0
    return amount


def extract_zip5(*texts: Any) -> Optional[str]:
    """Prefer a ZIP that follows a US state abbreviation; else a lone 5-digit ZIP."""
    for text in texts:
        if not text or not isinstance(text, str):
            continue
        match = _ZIP_IN_ADDRESS.search(text)
        if match:
            zipped = normalize_zip(match.group(1))
            if zipped:
                return zipped
    for text in texts:
        if not text or not isinstance(text, str):
            continue
        match = _ZIP_BARE.search(text)
        if match:
            zipped = normalize_zip(match.group(1))
            if zipped:
                return zipped
    return normalize_zip(str(texts[0])) if texts else None


def zip3_of(zip5: Optional[str]) -> Optional[str]:
    zipped = normalize_zip(zip5) if zip5 else None
    return zipped[:3] if zipped else None


def resolve_observation_zip(
    *,
    receipt_zip: str | None = None,
    receipt_address: str | None = None,
    store_name: str | None = None,
    account_zip: str | None = None,
    fallback_zip: str | None = None,
) -> Optional[str]:
    """Receipt header ZIP, then account ZIP, then weekly-ads / client fallback, else None."""
    return (
        extract_zip5(receipt_zip, receipt_address, store_name)
        or extract_zip5(account_zip)
        or extract_zip5(fallback_zip)
    )


def _year(raw: str) -> Optional[int]:
    if len(raw) == 2:
        year = 2000 + int(raw)
        # Two-digit years before 1990 are treated as 20xx already; reject far-future.
        if year > datetime.now(timezone.utc).year + 1:
            year -= 100
        return year
    year = int(raw)
    if 1990 <= year <= datetime.now(timezone.utc).year + 1:
        return year
    return None


def parse_receipt_date(value: Any) -> Optional[date]:
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc).date()
    if isinstance(value, date):
        return value
    if not value or not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    for pattern in _DATE_PATTERNS:
        match = pattern.search(text)
        if not match:
            continue
        try:
            if pattern.pattern.startswith(r"\b(\d{4})"):
                year, month, day = int(match.group(1)), int(match.group(2)), int(match.group(3))
            elif pattern.pattern.startswith(r"\b(\d{1,2})/"):
                month, day, year_raw = int(match.group(1)), int(match.group(2)), match.group(3)
                year = _year(year_raw)
                if year is None:
                    continue
            elif pattern.pattern.startswith(r"\b(Jan"):
                month = _MONTHS[match.group(1).lower()]
                day = int(match.group(2))
                year = _year(match.group(3))
                if year is None:
                    continue
            else:
                day = int(match.group(1))
                month = _MONTHS[match.group(2).lower()]
                year = _year(match.group(3))
                if year is None:
                    continue
            return date(year, month, day)
        except ValueError:
            continue
    return None


def parse_receipt_date_from_text(text: str | None) -> Optional[date]:
    if not text:
        return None
    # Prefer a date near the header (first 12 lines), then the whole body.
    lines = text.splitlines()
    header = "\n".join(lines[:12])
    return parse_receipt_date(header) or parse_receipt_date(text)


def extract_price_per_lb(*texts: Any) -> Optional[float]:
    for text in texts:
        if not text or not isinstance(text, str):
            continue
        match = _PRICE_PER_LB.search(text)
        if match:
            return _money(match.group(1))
    return None


def product_key_for_item(item: dict[str, Any] | None) -> Optional[str]:
    """Return a stable key: 12-digit UPC-A, or plu:XXXX, or None to skip."""
    if not item:
        return None
    existing = item.get("productKey") or item.get("product_key")
    if isinstance(existing, str) and existing.strip():
        parsed = _parse_existing_key(existing.strip())
        if parsed:
            return parsed

    plu_raw = item.get("plu")
    printed = "".join(c for c in str(item.get("upc") or item.get("barcode") or plu_raw or "") if c.isdigit())
    if item.get("matchSource") == "plu" or (plu_raw and len(printed) <= 5) or (
        printed and len(printed) <= 5 and plu_service.lookup_plu(printed)
    ):
        code = "".join(c for c in str(plu_raw or printed) if c.isdigit())
        if plu_service.lookup_plu(code or printed):
            # Organic 9xxxx stays distinct from the conventional 4-digit base.
            key_digits = printed if len(printed) in (4, 5) else code
            return f"plu:{key_digits}"

    # Random-weight codes are not manufacturer UPCs; only a per-lb price can be kept,
    # and even then there is no stable product key unless a PLU/UPC exists.
    raw_code = item.get("upc") or item.get("barcode") or printed
    if barcode_service.is_random_weight_code(str(raw_code) if raw_code else None):
        return None

    for candidate_source in (item.get("barcode"), item.get("upc"), printed):
        candidates = barcode_service.receipt_barcode_candidates(
            str(candidate_source) if candidate_source else None
        )
        for code in candidates:
            digits = "".join(c for c in code if c.isdigit())
            if len(digits) == 12:
                return digits
            if len(digits) == 13 and digits.startswith("0"):
                return digits[1:]
            if len(digits) == 14 and digits.startswith("00"):
                return digits[2:]
    return None


def _parse_existing_key(value: str) -> Optional[str]:
    text = value.strip()
    if text.lower().startswith("plu:"):
        digits = "".join(c for c in text[4:] if c.isdigit())
        if plu_service.lookup_plu(digits):
            return f"plu:{digits}"
        return None
    digits = "".join(c for c in text if c.isdigit())
    if len(digits) == 12:
        return digits
    candidates = barcode_service.receipt_barcode_candidates(digits or text)
    for code in candidates:
        d = "".join(c for c in code if c.isdigit())
        if len(d) == 12:
            return d
        if len(d) == 13 and d.startswith("0"):
            return d[1:]
    return None


def persist_barcode_for_item(item: dict[str, Any]) -> Optional[str]:
    """Barcode to store on the pantry item so Item Details can load history."""
    if item.get("barcode"):
        digits = "".join(c for c in str(item["barcode"]) if c.isdigit())
        if len(digits) >= 8:
            return str(item["barcode"])
    key = product_key_for_item(item)
    return key


def unit_price_for_item(item: dict[str, Any] | None) -> Optional[float]:
    """Unit price in dollars. Skip random-weight lines unless a per-lb price exists."""
    if not item:
        return None
    raw_code = item.get("upc") or item.get("barcode")
    per_lb = _money(item.get("pricePerLb") or item.get("price_per_lb")) or extract_price_per_lb(
        item.get("rawLine"), item.get("name"), str(item.get("unit") or "")
    )
    is_weight = bool(per_lb) or _LB_UNIT.match(str(item.get("unit") or ""))
    if barcode_service.is_random_weight_code(str(raw_code) if raw_code else None) and not per_lb:
        return None
    if per_lb:
        return per_lb
    explicit = _money(item.get("unitPrice") or item.get("unit_price"))
    if explicit:
        return explicit
    line = _money(item.get("price"))
    if line is None:
        return None
    qty = _qty(item.get("quantity"))
    if is_weight and qty and qty != 1:
        return round(line / qty, 2)
    if qty > 1:
        return round(line / qty, 2)
    return line


def receipt_content_hash(
    *,
    store_name: str | None,
    receipt_date: date | None,
    lines: Iterable[tuple[str, float, float]],
) -> str:
    store = re.sub(r"\s+", " ", (store_name or "").strip().lower())
    date_part = receipt_date.isoformat() if receipt_date else ""
    packed = "|".join(
        f"{key}:{price:.2f}:{qty:g}"
        for key, price, qty in sorted(lines, key=lambda row: row[0])
    )
    payload = f"v1|{store}|{date_part}|{packed}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def percentile(values: list[float], p: float) -> Optional[float]:
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return round(ordered[0], 2)
    p = min(1.0, max(0.0, p))
    index = (len(ordered) - 1) * p
    lo = math.floor(index)
    hi = math.ceil(index)
    if lo == hi:
        return round(ordered[int(index)], 2)
    lower = ordered[lo] * (hi - index)
    upper = ordered[hi] * (index - lo)
    return round(lower + upper, 2)


def median(values: list[float]) -> Optional[float]:
    return percentile(values, 0.5)


def badge_for_price(price: float, pool_prices: list[float], distinct_users: int) -> Optional[dict[str, Any]]:
    """Return a badge dict, or None when the pool is too small."""
    amount = _money(price)
    if amount is None or distinct_users < K_ANON_USERS or len(pool_prices) < K_ANON_USERS:
        return None
    mid = median(pool_prices)
    if mid is None or mid <= 0:
        return None
    p10 = percentile(pool_prices, 0.10) if len(pool_prices) >= P10_MIN_OBSERVATIONS else None
    delta_pct = round((amount - mid) / mid * 100, 1)
    if (p10 is not None and amount <= p10) or amount <= round(mid * (1 - GREAT_DISCOUNT), 2):
        level, label = "great", "Great"
    elif amount < mid:
        level, label = "good", "Good"
    elif amount == mid:
        level, label = "typical", "Typical"
    else:
        level, label = "high", "High"
    return {
        "level": level,
        "label": label,
        "median": mid,
        "p10": p10,
        "deltaPct": delta_pct,
        "sampleCount": len(pool_prices),
        "sampleUsers": distinct_users,
    }


def week_start_utc(when: datetime | date) -> date:
    if isinstance(when, datetime):
        day = when.astimezone(timezone.utc).date()
    else:
        day = when
    return day - timedelta(days=day.weekday())


def choose_pool(
    rows: list[dict[str, Any]],
    zip5: Optional[str],
) -> tuple[Optional[str], list[float], int]:
    """Pick the tightest geo that meets k-anon. Returns (level, prices, user_count)."""
    z5 = normalize_zip(zip5) if zip5 else None
    z3 = zip3_of(z5)

    def select(predicate) -> tuple[list[float], int]:
        chosen = [row for row in rows if predicate(row)]
        users = {row["user_id"] for row in chosen}
        return [float(row["unit_price"]) for row in chosen], len(users)

    if z5:
        prices, users = select(lambda row: row.get("store_zip") == z5)
        if users >= K_ANON_USERS:
            return "zip5", prices, users
    if z3:
        prices, users = select(lambda row: row.get("zip3") == z3)
        if users >= K_ANON_USERS:
            return "zip3", prices, users
    prices, users = select(lambda _row: True)
    if users >= K_ANON_USERS:
        return "national", prices, users
    return None, [], users


def weekly_aggregates(
    rows: list[dict[str, Any]],
    zip5: Optional[str],
) -> list[dict[str, Any]]:
    z5 = normalize_zip(zip5) if zip5 else None
    z3 = zip3_of(z5)
    buckets: dict[date, list[dict[str, Any]]] = {}
    for row in rows:
        observed = row["observed_at"]
        start = week_start_utc(observed)
        buckets.setdefault(start, []).append(row)

    def bucket_stats(items: list[dict[str, Any]], predicate) -> Optional[dict[str, Any]]:
        chosen = [row for row in items if predicate(row)]
        users = {row["user_id"] for row in chosen}
        if len(users) < K_ANON_USERS:
            return None
        mid = median([float(row["unit_price"]) for row in chosen])
        if mid is None:
            return None
        return {"median": mid, "count": len(chosen)}

    weeks: list[dict[str, Any]] = []
    for start in sorted(buckets):
        items = buckets[start]
        entry: dict[str, Any] = {"weekStart": start.isoformat()}
        if z5:
            stats = bucket_stats(items, lambda row, expected=z5: row.get("store_zip") == expected)
            if stats:
                entry["zip5"] = stats
        if z3:
            stats = bucket_stats(items, lambda row, expected=z3: row.get("zip3") == expected)
            if stats:
                entry["zip3"] = stats
        national = bucket_stats(items, lambda _row: True)
        if national:
            entry["national"] = national
        area = entry.get("zip5") or entry.get("zip3") or entry.get("national")
        if area:
            if entry.get("zip5"):
                entry["areaLevel"] = "zip5"
            elif entry.get("zip3"):
                entry["areaLevel"] = "zip3"
            else:
                entry["areaLevel"] = "national"
            entry["area"] = area
        if "area" in entry or "national" in entry:
            weeks.append(entry)
    return weeks


def public_mine(rows: list[dict[str, Any]], user_id: str) -> list[dict[str, Any]]:
    mine = []
    for row in rows:
        if row.get("user_id") != user_id:
            continue
        observed = row["observed_at"]
        if isinstance(observed, datetime):
            observed_at = observed.astimezone(timezone.utc).date().isoformat()
        elif isinstance(observed, date):
            observed_at = observed.isoformat()
        else:
            observed_at = str(observed)[:10]
        mine.append(
            {
                "observedAt": observed_at,
                "unitPrice": float(row["unit_price"]),
                "storeName": row.get("store_name"),
                "quantity": float(row.get("quantity") or 1),
                "unit": row.get("unit") or "units",
            }
        )
    mine.sort(key=lambda item: item["observedAt"])
    return mine


def annotate_scan_result(result: dict[str, Any]) -> dict[str, Any]:
    """Add storeZip, receiptDate, and per-item productKey / unitPrice (no DB writes)."""
    raw_text = result.get("rawText") or ""
    store_zip = extract_zip5(
        result.get("storeZip") or result.get("store_zip"),
        result.get("storeAddress") or result.get("store_address"),
        result.get("store"),
        raw_text,
    )
    receipt_date = parse_receipt_date(result.get("receiptDate") or result.get("receipt_date"))
    if receipt_date is None:
        receipt_date = parse_receipt_date_from_text(raw_text)
    if store_zip:
        result["storeZip"] = store_zip
    if receipt_date:
        result["receiptDate"] = receipt_date.isoformat()
    for item in result.get("items") or []:
        if not isinstance(item, dict):
            continue
        key = product_key_for_item(item)
        price = unit_price_for_item(item)
        if key:
            item["productKey"] = key
        if price is not None:
            item["unitPrice"] = price
    return result


def attach_price_signals(
    result: dict[str, Any],
    *,
    user_id: str,
    fallback_zip: str | None = None,
    include_badges: bool = True,
) -> dict[str, Any]:
    """Annotate a scan payload and, for paid users, attach k-anon badges.

    Product keys and unit prices are added for every user so confirm can
    record observations. Area/national averages and badges stay Pro-only.
    """
    annotate_scan_result(result)
    if not include_badges:
        return result
    from backend.services import user_profile as user_profile_service

    account_zip = None
    try:
        account_zip = user_profile_service.get_user_zip(user_id)
    except Exception:
        account_zip = None
    zip5 = resolve_observation_zip(
        receipt_zip=result.get("storeZip"),
        account_zip=account_zip,
        fallback_zip=fallback_zip,
    )
    items = [item for item in (result.get("items") or []) if isinstance(item, dict)]
    keys = [item["productKey"] for item in items if item.get("productKey")]
    pools = load_recent_pools(keys, days=BADGE_DAYS) if keys else {}
    for item in items:
        key = item.get("productKey")
        price = item.get("unitPrice")
        if not key or price is None:
            continue
        level, prices, users = choose_pool(pools.get(key) or [], zip5)
        badge = badge_for_price(float(price), prices, users)
        if badge:
            badge["basis"] = level
            item["priceBadge"] = badge
    return result


def _observed_at(receipt_date: Optional[date], now: Optional[datetime] = None) -> datetime:
    current = now or datetime.now(timezone.utc)
    if receipt_date:
        return datetime(receipt_date.year, receipt_date.month, receipt_date.day, tzinfo=timezone.utc)
    return current


def prepared_lines(
    items: Iterable[dict[str, Any]],
) -> list[dict[str, Any]]:
    prepared: list[dict[str, Any]] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        key = product_key_for_item(item)
        price = unit_price_for_item(item)
        if not key or price is None:
            continue
        unit = str(item.get("unit") or "units").strip()[:20] or "units"
        if item.get("pricePerLb") or item.get("price_per_lb") or extract_price_per_lb(
            item.get("rawLine"), item.get("name")
        ):
            unit = "lb"
        prepared.append(
            {
                "product_key": key,
                "unit_price": price,
                "quantity": _qty(item.get("quantity")),
                "unit": unit,
            }
        )
    return prepared


def record_observations(
    user_id: str,
    payload: dict[str, Any],
    *,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    """Insert observations for a confirmed receipt. Idempotent per user+hash+key."""
    current = now or datetime.now(timezone.utc)
    items = payload.get("items") or []
    prepared = prepared_lines(items)
    store_name = str(payload.get("store") or payload.get("storeName") or "").strip()[:80] or None
    receipt_date = parse_receipt_date(payload.get("receiptDate") or payload.get("receipt_date"))
    from backend.services import user_profile as user_profile_service

    account_zip = payload.get("accountZip") or payload.get("account_zip")
    if not account_zip:
        try:
            account_zip = user_profile_service.get_user_zip(user_id)
        except Exception:
            account_zip = None
    store_zip = resolve_observation_zip(
        receipt_zip=payload.get("storeZip") or payload.get("store_zip"),
        receipt_address=payload.get("storeAddress") or payload.get("store_address"),
        store_name=store_name,
        account_zip=account_zip,
        fallback_zip=payload.get("fallbackZip") or payload.get("fallback_zip"),
    )
    z3 = zip3_of(store_zip)
    observed = _observed_at(receipt_date, current)
    if not prepared:
        return {"recorded": 0, "deduped": 0, "skipped": len(items), "receiptHash": None}
    receipt_hash = receipt_content_hash(
        store_name=store_name,
        receipt_date=receipt_date,
        lines=[(row["product_key"], row["unit_price"], row["quantity"]) for row in prepared],
    )
    recorded = 0
    deduped = 0
    skipped = len(items) - len(prepared)
    with db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    COUNT(*)::int AS rows,
                    COUNT(DISTINCT receipt_hash)::int AS receipts
                FROM price_observations
                WHERE user_id = %s
                  AND created_at >= %s
                """,
                (user_id, current.astimezone(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)),
            )
            usage = cur.fetchone() or {"rows": 0, "receipts": 0}
            if usage["receipts"] >= MAX_RECEIPTS_PER_DAY or usage["rows"] >= MAX_OBSERVATIONS_PER_DAY:
                return {
                    "recorded": 0,
                    "deduped": 0,
                    "skipped": len(items),
                    "receiptHash": receipt_hash,
                    "rateLimited": True,
                }
            for row in prepared:
                cur.execute(
                    """
                    INSERT INTO price_observations (
                        product_key, unit_price, quantity, unit,
                        store_name, store_zip, zip3, observed_at,
                        user_id, receipt_hash
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (user_id, receipt_hash, product_key) DO NOTHING
                    RETURNING id
                    """,
                    (
                        row["product_key"],
                        row["unit_price"],
                        row["quantity"],
                        row["unit"],
                        store_name,
                        store_zip,
                        z3,
                        observed,
                        user_id,
                        receipt_hash,
                    ),
                )
                if cur.fetchone():
                    recorded += 1
                else:
                    deduped += 1
    return {
        "recorded": recorded,
        "deduped": deduped,
        "skipped": skipped,
        "receiptHash": receipt_hash,
        "storeZip": store_zip,
    }


def _row_from_db(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "user_id": row["user_id"],
        "unit_price": float(row["unit_price"]),
        "quantity": float(row["quantity"]) if row.get("quantity") is not None else 1.0,
        "unit": row.get("unit") or "units",
        "store_name": row.get("store_name"),
        "store_zip": row.get("store_zip"),
        "zip3": row.get("zip3"),
        "observed_at": row["observed_at"],
        "product_key": row["product_key"],
    }


def load_recent_pools(product_keys: list[str], days: int = HISTORY_DAYS) -> dict[str, list[dict[str, Any]]]:
    if not product_keys:
        return {}
    since = datetime.now(timezone.utc) - timedelta(days=days)
    with db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT product_key, user_id, unit_price, quantity, unit,
                       store_name, store_zip, zip3, observed_at
                FROM price_observations
                WHERE product_key = ANY(%s)
                  AND observed_at >= %s
                ORDER BY observed_at ASC
                """,
                (product_keys, since),
            )
            rows = cur.fetchall() or []
    pools: dict[str, list[dict[str, Any]]] = {key: [] for key in product_keys}
    for row in rows:
        pools.setdefault(row["product_key"], []).append(_row_from_db(row))
    return pools


def history_for_product(
    user_id: str,
    product_key: str,
    *,
    compare_price: float | None = None,
    zip5: str | None = None,
) -> dict[str, Any]:
    key = _parse_existing_key(product_key) or product_key_for_item({"barcode": product_key, "upc": product_key})
    if not key:
        return {
            "productKey": None,
            "badge": None,
            "mine": [],
            "weeks": [],
        }
    zipped = extract_zip5(zip5)
    pools = load_recent_pools([key], days=HISTORY_DAYS)
    rows = pools.get(key) or []
    badge_rows = [
        row
        for row in rows
        if _as_utc(row["observed_at"]) >= datetime.now(timezone.utc) - timedelta(days=BADGE_DAYS)
    ]
    level, prices, users = choose_pool(badge_rows, zipped)
    price = _money(compare_price)
    if price is None:
        mine_prices = [float(row["unit_price"]) for row in badge_rows if row.get("user_id") == user_id]
        price = mine_prices[-1] if mine_prices else None
    badge = badge_for_price(price, prices, users) if price is not None else None
    if badge:
        badge["basis"] = level
    return {
        "productKey": key,
        "badge": badge,
        "mine": public_mine(rows, user_id),
        "weeks": weekly_aggregates(rows, zipped),
    }


def _as_utc(value: datetime | date) -> datetime:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)
    return datetime(value.year, value.month, value.day, tzinfo=timezone.utc)


def signals_for_items(
    user_id: str,
    items: list[dict[str, Any]],
    *,
    zip5: str | None = None,
) -> list[dict[str, Any]]:
    del user_id  # badges are anonymous; user_id kept for a consistent signed-in API.
    prepared = []
    for item in items:
        key = product_key_for_item(item)
        price = unit_price_for_item(item)
        if key and price is not None:
            prepared.append({"productKey": key, "unitPrice": price})
    pools = load_recent_pools([row["productKey"] for row in prepared], days=BADGE_DAYS)
    zipped = extract_zip5(zip5)
    signals = []
    for row in prepared:
        level, prices, users = choose_pool(pools.get(row["productKey"]) or [], zipped)
        badge = badge_for_price(row["unitPrice"], prices, users)
        if badge:
            badge["basis"] = level
        signals.append(
            {
                "productKey": row["productKey"],
                "unitPrice": row["unitPrice"],
                "priceBadge": badge,
            }
        )
    return signals
