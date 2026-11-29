"""Barcode lookup with Open Food Facts and local cache."""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import logging

import httpx

from database.db import db_connection

logger = logging.getLogger(__name__)

# Names shorter than this are treated as junk (PP-075 first-letter commit, PP-181).
MIN_USABLE_PRODUCT_NAME_LENGTH = 3
UNKNOWN_PRODUCT_PLACEHOLDER = "unknown product"

OPEN_FOOD_FACTS_API = "https://world.openfoodfacts.org/api/v0/product"
UPCITEMDB_API = "https://api.upcitemdb.com/prod/trial/lookup"
OPEN_FOOD_FACTS_SEARCH_API = "https://world.openfoodfacts.org/cgi/search.pl"
PRODUCT_CACHE_MAX_AGE_DAYS = int(os.getenv("PRODUCT_CACHE_MAX_AGE_DAYS", "60"))
OPEN_FOOD_FACTS_TIMEOUT_SECONDS = 4.0
OPEN_FOOD_FACTS_SEARCH_TIMEOUT_SECONDS = 2.0
UPCITEMDB_TIMEOUT_SECONDS = 6.0
LOOKUP_USER_AGENT = "PantryHub/1.0 (https://www.mypantryhub.com)"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def is_usable_product_name(name: Any) -> bool:
    """True when a name is long enough to cache or show as a real product title."""
    if not isinstance(name, str):
        return False
    cleaned = " ".join(name.split())
    if len(cleaned) < MIN_USABLE_PRODUCT_NAME_LENGTH:
        return False
    if cleaned.lower() == UNKNOWN_PRODUCT_PLACEHOLDER:
        return False
    return True


def _map_category(categories: str, pnns: str) -> str:
    categories = categories.lower()
    pnns = pnns.lower()
    if any(k in categories or k in pnns for k in ("produce", "fruit", "vegetable", "fruits", "vegetables")):
        return "produce"
    if "dairy" in pnns or "milk" in pnns or "cheese" in categories or "cheese" in pnns:
        return "dairy"
    if "frozen" in categories or "frozen" in pnns:
        return "frozen"
    if any(k in categories or k in pnns for k in ("meat", "seafood", "fish")):
        return "meat"
    if any(k in categories or k in pnns for k in ("condiment", "sauce", "vinegar", "seasoning", "canned", "pasta", "soup", "bakery", "bread")):
        return "pantry"
    if any(k in categories or k in pnns for k in ("beverage", "drink")):
        return "beverages"
    if any(k in categories or k in pnns for k in ("snack", "sweet")):
        return "snacks"
    return "other"


def barcode_variants(barcode: str) -> list[str]:
    """UPC-A (12) and EAN-13 (leading 0 + 12) are the same retail code."""
    clean = "".join(c for c in barcode if c.isdigit())
    variants = [clean]
    if len(clean) == 12:
        variants.append("0" + clean)
    elif len(clean) == 13 and clean.startswith("0"):
        variants.append(clean[1:])
    seen: set[str] = set()
    out: list[str] = []
    for value in variants:
        if value and value not in seen:
            seen.add(value)
            out.append(value)
    return out


def get_cached_product(barcode: str, max_age_days: Optional[int] = None) -> Optional[dict[str, Any]]:
    """Return a cached product only when its name is usable.

    1–2 character names (and the 'Unknown Product' placeholder) are not
    treated as hits, so a later lookup can refresh them from a provider.
    """
    for variant in barcode_variants(barcode):
        hit = get_product_by_barcode(variant, max_age_days)
        if hit and is_usable_product_name(hit.get("name")):
            return hit
    return None


def _row_to_product(row: dict[str, Any]) -> dict[str, Any]:
    nutrition = None
    if row.get("nutrition"):
        try:
            nutrition = json.loads(row["nutrition"])
        except (json.JSONDecodeError, TypeError):
            nutrition = None
    return {
        "barcode": row["barcode"],
        "name": row["name"],
        "brand": row.get("brand"),
        "category": row["category"],
        "imageUrl": row.get("image_url"),
        "ingredients": row.get("ingredients"),
        "nutrition": nutrition,
        "source": row["source"],
        "infoLastSynced": row["info_last_synced"],
    }


def get_product_by_barcode(barcode: str, max_age_days: Optional[int] = None) -> Optional[dict[str, Any]]:
    with db_connection() as conn:
        with conn.cursor() as cur:
            if max_age_days is not None:
                cutoff = (datetime.now(timezone.utc) - timedelta(days=max_age_days)).isoformat()
                cur.execute(
                    "SELECT * FROM product_cache WHERE barcode = %s AND info_last_synced >= %s",
                    (barcode, cutoff),
                )
            else:
                cur.execute("SELECT * FROM product_cache WHERE barcode = %s", (barcode,))
            row = cur.fetchone()
            return _row_to_product(row) if row else None


def ensure_product_cached(
    barcode: str,
    *,
    name: str,
    category: str,
    brand: Optional[str] = None,
    image_url: Optional[str] = None,
    source: str = "manual_entry",
) -> None:
    """Upsert minimal product metadata when an item is saved with a barcode."""
    if not is_usable_product_name(name):
        return
    existing = get_product_by_barcode(barcode)
    if existing and is_usable_product_name(existing.get("name")):
        return
    save_product(
        {
            "barcode": barcode,
            "name": name,
            "brand": brand,
            "category": category,
            "imageUrl": image_url,
            "source": source,
        }
    )


def save_product(data: dict[str, Any]) -> None:
    if not is_usable_product_name(data.get("name")):
        logger.warning(
            "Refusing to cache unusable product name %r for barcode %s",
            data.get("name"),
            data.get("barcode"),
        )
        return
    # A later catalog hit without a photo must not wipe a photo we already have
    # (including one saved from a user-confirmed barcode scan).
    existing = get_product_by_barcode(str(data.get("barcode") or ""))
    if existing:
        if existing.get("imageUrl") and not data.get("imageUrl"):
            data["imageUrl"] = existing["imageUrl"]
        if existing.get("brand") and not data.get("brand"):
            data["brand"] = existing["brand"]
    now = _now()
    nutrition = json.dumps(data["nutrition"]) if data.get("nutrition") else None
    with db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO product_cache (
                    barcode, name, brand, category, image_url, ingredients,
                    nutrition, source, info_last_synced, updated_at,
                    needs_sync, sync_retry_count, last_error
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 0, 0, NULL)
                ON CONFLICT (barcode) DO UPDATE SET
                    name = EXCLUDED.name,
                    brand = EXCLUDED.brand,
                    category = EXCLUDED.category,
                    image_url = EXCLUDED.image_url,
                    ingredients = EXCLUDED.ingredients,
                    nutrition = EXCLUDED.nutrition,
                    source = EXCLUDED.source,
                    info_last_synced = EXCLUDED.info_last_synced,
                    updated_at = EXCLUDED.updated_at,
                    needs_sync = 0,
                    sync_retry_count = 0,
                    last_error = NULL
                """,
                (
                    data["barcode"],
                    data["name"],
                    data.get("brand"),
                    data["category"],
                    data.get("imageUrl"),
                    data.get("ingredients"),
                    nutrition,
                    data.get("source", "openfoodfacts"),
                    now,
                    now,
                ),
            )


def apply_name_to_junk_barcode_items(barcode: str, name: str) -> int:
    """Rename pantry items for this barcode whose current name is unusable.

    Only updates rows whose trimmed name is empty or 1–2 characters, so a
    user-typed real name is left alone. Returns the number of rows updated.
    """
    if not is_usable_product_name(name):
        return 0
    variants = barcode_variants(barcode)
    if not variants:
        return 0
    with db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE pantry_items
                SET name = %s,
                    last_updated = %s
                WHERE barcode = ANY(%s)
                  AND length(btrim(name)) BETWEEN 0 AND %s
                """,
                (name, _now(), variants, MIN_USABLE_PRODUCT_NAME_LENGTH - 1),
            )
            return cur.rowcount or 0


def mark_product_needs_sync(barcode: str, error: Optional[str] = None) -> None:
    """Flag a cached product for background retry after a failed lookup."""
    with db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE product_cache
                SET needs_sync = 1,
                    sync_retry_count = COALESCE(sync_retry_count, 0) + 1,
                    last_error = %s,
                    updated_at = %s
                WHERE barcode = %s
                """,
                (error, _now(), barcode),
            )


def _lookup_headers() -> dict[str, str]:
    return {
        "Accept": "application/json",
        "User-Agent": LOOKUP_USER_AGENT,
    }


async def lookup_open_food_facts(barcode: str) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=OPEN_FOOD_FACTS_TIMEOUT_SECONDS) as client:
            response = await client.get(
                f"{OPEN_FOOD_FACTS_API}/{barcode}.json",
                headers=_lookup_headers(),
            )
        if response.status_code == 429:
            logger.warning("Open Food Facts rate-limited barcode %s", barcode)
            return {
                "success": False,
                "cached": False,
                "rateLimited": True,
                "timeout": False,
                "error": "Rate limit exceeded. Please try again later.",
            }
        if not response.is_success:
            logger.warning(
                "Open Food Facts HTTP %s for barcode %s",
                response.status_code,
                barcode,
            )
            return {
                "success": False,
                "cached": False,
                "timeout": False,
                "error": f"HTTP error {response.status_code}",
            }
        data = response.json()
        if data.get("status") != 1 or not data.get("product"):
            return {
                "success": False,
                "cached": False,
                "notFound": True,
                "error": "Product not found in Open Food Facts",
            }
        product = data["product"]
        category = _map_category(
            product.get("categories", "") or "",
            product.get("pnns_groups_1", "") or "",
        )
        nutriments = product.get("nutriments") or {}
        nutrition: dict[str, float] = {}
        for src, dst in [
            ("energy-kcal", "calories"),
            ("proteins", "protein"),
            ("carbohydrates", "carbs"),
            ("fat", "fat"),
            ("salt", "sodium"),
            ("sugars", "sugars"),
        ]:
            if nutriments.get(src) is not None:
                nutrition[dst] = float(nutriments[src])
        return {
            "success": True,
            "cached": False,
            "product": {
                "barcode": barcode,
                "name": product.get("product_name") or product.get("generic_name") or "Unknown Product",
                "brand": (product.get("brands") or "").split(",")[0].strip() or None,
                "category": category,
                "imageUrl": product.get("image_url"),
                "ingredients": product.get("ingredients_text"),
                "nutrition": nutrition or None,
                "source": "openfoodfacts",
                "infoLastSynced": _now(),
            },
        }
    except httpx.TimeoutException:
        logger.warning("Open Food Facts timed out for barcode %s", barcode)
        return {
            "success": False,
            "cached": False,
            "timeout": True,
            "error": "Request timed out",
        }
    except Exception as exc:
        logger.warning("Open Food Facts failed for barcode %s: %s", barcode, exc)
        return {"success": False, "cached": False, "error": f"Failed to fetch: {exc}"}


async def lookup_upcitemdb(barcode: str) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=UPCITEMDB_TIMEOUT_SECONDS) as client:
            response = await client.get(
                UPCITEMDB_API,
                params={"upc": barcode},
                headers=_lookup_headers(),
            )
        if response.status_code == 429:
            logger.warning("UPCitemdb rate-limited barcode %s", barcode)
            return {
                "success": False,
                "cached": False,
                "rateLimited": True,
                "error": "Rate limit exceeded. Please try again later.",
            }
        if not response.is_success:
            logger.warning("UPCitemdb HTTP %s for barcode %s", response.status_code, barcode)
            return {"success": False, "cached": False, "error": f"HTTP error {response.status_code}"}
        data = response.json()
        items = data.get("items") or []
        if not items:
            return {"success": False, "cached": False, "notFound": True, "error": "Product not found"}
        item = items[0]
        images = item.get("images") or []
        image_url = images[0] if isinstance(images, list) and images else None
        category_text = " ".join(
            str(part) for part in (item.get("category"), item.get("description"), item.get("title")) if part
        )
        return {
            "success": True,
            "cached": False,
            "product": {
                "barcode": barcode,
                "name": item.get("title") or item.get("brand") or "Unknown Product",
                "brand": (item.get("brand") or "").strip() or None,
                "category": _map_category(category_text, ""),
                "imageUrl": image_url,
                "ingredients": item.get("description"),
                "nutrition": None,
                "source": "upcitemdb",
                "infoLastSynced": _now(),
            },
        }
    except httpx.TimeoutException:
        logger.warning("UPCitemdb timed out for barcode %s", barcode)
        return {"success": False, "cached": False, "timeout": True, "error": "Request timed out"}
    except Exception as exc:
        logger.warning("UPCitemdb failed for barcode %s: %s", barcode, exc)
        return {"success": False, "cached": False, "error": f"Failed to fetch: {exc}"}


def _should_skip_remaining_source_attempts(result: dict[str, Any]) -> bool:
    return bool(
        result.get("timeout")
        or result.get("rateLimited")
        or str(result.get("error") or "").startswith("HTTP error")
    )


def _has_usable_product(result: dict[str, Any]) -> bool:
    product = result.get("product") if result.get("success") else None
    return bool(product and is_usable_product_name(product.get("name")))


def _has_product_image(product: dict[str, Any] | None) -> bool:
    return bool(str((product or {}).get("imageUrl") or "").strip())


def _merge_catalog_product(base: dict[str, Any], extra: dict[str, Any]) -> dict[str, Any]:
    """Keep the first usable name; fill image/brand from a later source if missing."""
    merged = dict(base)
    if not _has_product_image(merged) and _has_product_image(extra):
        merged["imageUrl"] = extra.get("imageUrl")
        if extra.get("source"):
            merged["imageSource"] = extra.get("source")
    if not merged.get("brand") and extra.get("brand"):
        merged["brand"] = extra.get("brand")
    return merged


async def lookup_external_product(barcode: str) -> dict[str, Any]:
    """Try Open Food Facts, then UPCitemdb. Also try UPC-A / EAN-13 variants.

    If OFF has a usable name but no image, UPCitemdb is still queried to fill
    the photo/brand. Timeouts and HTTP failures are not a cacheable miss.
    """
    last: dict[str, Any] = {"success": False, "cached": False, "error": "Product not found"}
    requested = "".join(c for c in barcode if c.isdigit())
    off_hit: dict[str, Any] | None = None
    for variant in barcode_variants(requested):
        result = await lookup_open_food_facts(variant)
        last = result
        if _has_usable_product(result):
            result["product"]["barcode"] = requested
            if _has_product_image(result["product"]):
                return result
            off_hit = result
            break
        if result.get("success") and result.get("product"):
            last = {
                "success": False,
                "cached": False,
                "notFound": True,
                "error": "Product name missing or too short",
            }
            continue
        if _should_skip_remaining_source_attempts(result):
            break
    for variant in barcode_variants(requested):
        result = await lookup_upcitemdb(variant)
        last = result
        if _has_usable_product(result):
            result["product"]["barcode"] = requested
            if off_hit:
                result["product"] = _merge_catalog_product(off_hit["product"], result["product"])
            return result
        if result.get("success") and result.get("product"):
            last = {
                "success": False,
                "cached": False,
                "notFound": True,
                "error": "Product name missing or too short",
            }
            continue
        if _should_skip_remaining_source_attempts(result):
            break
    if off_hit:
        return off_hit
    return last


def gtin_check_digit(body: str) -> str:
    """GTIN check digit for a 7, 11, or 12-digit body (EAN-8 / UPC-A / EAN-13)."""
    total = 0
    for index, char in enumerate(reversed(body)):
        total += int(char) * (3 if index % 2 == 0 else 1)
    return str((10 - (total % 10)) % 10)


def is_valid_gtin(digits: str) -> bool:
    if not digits.isdigit() or len(digits) not in (8, 12, 13, 14):
        return False
    return gtin_check_digit(digits[:-1]) == digits[-1]


# Produce PLUs are typically 4–5 digits. Retail UPC/EAN codes are 8+.
MIN_RECEIPT_BARCODE_DIGITS = 8


def expand_upc_e(upc_e: str) -> str | None:
    """Expand an 8-digit UPC-E (number system 0 or 1) to UPC-A, or None."""
    digits = "".join(c for c in (upc_e or "") if c.isdigit())
    if len(digits) != 8 or digits[0] not in "01":
        return None
    number_system, check, body = digits[0], digits[7], digits[1:7]
    last = body[5]
    if last in "012":
        upc_a = f"{number_system}{body[0]}{body[1]}{last}0000{body[2]}{body[3]}{body[4]}{check}"
    elif last == "3":
        upc_a = f"{number_system}{body[0]}{body[1]}{body[2]}00000{body[3]}{body[4]}{check}"
    elif last == "4":
        upc_a = f"{number_system}{body[0]}{body[1]}{body[2]}{body[3]}00000{body[4]}{check}"
    else:
        upc_a = f"{number_system}{body[0]}{body[1]}{body[2]}{body[3]}{body[4]}0000{last}{check}"
    if gtin_check_digit(upc_a[:11]) != upc_a[11]:
        return None
    return upc_a


def is_random_weight_code(raw: str | None) -> bool:
    """In-store random-weight / price-embedded codes start with 2 (or 02 as EAN-13).

    These encode a store item number plus the price, so they must not be
    looked up as manufacturer UPCs. 10-digit CashSaver-style codes that
    happen to start with 2 (e.g. Folgers ``2550030439``) are not random-weight.
    """
    digits = "".join(c for c in (raw or "") if c.isdigit())
    # 12-digit UPC-A prefix 2, or the EAN-13 form (2… / 02…). 10- and 11-digit
    # codes starting with 2 can be CashSaver-style manufacturer UPCs (Folgers).
    if len(digits) == 12 and digits.startswith("2"):
        return True
    if len(digits) == 13 and digits.startswith(("2", "02")):
        return True
    return False


def receipt_barcode_candidates(raw: str | None) -> list[str]:
    """Normalize a receipt-printed product code into UPC-A / EAN lookup keys.

    CashSaver (and similar) often print 10-digit codes that drop the UPC-A
    leading zero and the trailing check digit, e.g. ``4900007596`` →
    ``049000075960`` and ``2550030439`` → ``025500304397``. Short PLUs and
    random-weight (price-embedded) codes are skipped. 8-digit UPC-E is
    expanded to UPC-A. EAN-13 / GTIN-14 collapse to UPC-A when they carry
    a leading zero. Existing ``barcode_variants`` still adds the EAN-13
    form at lookup time.
    """
    digits = "".join(c for c in (raw or "") if c.isdigit())
    if len(digits) < MIN_RECEIPT_BARCODE_DIGITS or len(digits) > 14:
        return []
    if is_random_weight_code(digits):
        return []

    out: list[str] = []
    seen: set[str] = set()

    def add(code: str) -> None:
        if code and code not in seen:
            seen.add(code)
            out.append(code)

    if len(digits) == 8:
        expanded = expand_upc_e(digits)
        if expanded:
            add(expanded)
        else:
            add(digits)  # EAN-8
        return out

    if len(digits) in (10, 11):
        body11 = digits.zfill(11)
        add(body11 + gtin_check_digit(body11))
        # 11 digits that already include the check digit but dropped the
        # leading 0. Do not apply this when the value already starts with 0
        # (that is the 11-digit UPC-A body) — a padded checksum can collide.
        if len(digits) == 11 and not digits.startswith("0"):
            padded12 = "0" + digits
            if is_valid_gtin(padded12):
                add(padded12)
        return [code for code in out if not is_random_weight_code(code)]

    if len(digits) == 14 and digits.startswith("0") and is_valid_gtin(digits[1:]):
        digits = digits[1:]
    if len(digits) == 13 and digits.startswith("0") and is_valid_gtin(digits[1:]):
        add(digits[1:])
        add(digits)
        return out

    add(digits)
    return out


async def search_open_food_facts_by_name(name: str) -> dict[str, Any]:
    """Cheap, short-timeout Open Food Facts search when a receipt line has no code."""
    query = " ".join(str(name or "").split())[:80]
    if len(query) < 3:
        return {"success": False, "cached": False, "notFound": True, "error": "Query too short"}
    try:
        async with httpx.AsyncClient(timeout=OPEN_FOOD_FACTS_SEARCH_TIMEOUT_SECONDS) as client:
            response = await client.get(
                OPEN_FOOD_FACTS_SEARCH_API,
                params={
                    "search_terms": query,
                    "search_simple": 1,
                    "action": "process",
                    "json": 1,
                    "page_size": 1,
                },
                headers=_lookup_headers(),
            )
        if response.status_code == 429:
            logger.warning("Open Food Facts rate-limited name search %r", query)
            return {
                "success": False,
                "cached": False,
                "rateLimited": True,
                "timeout": False,
                "error": "Rate limit exceeded. Please try again later.",
            }
        if not response.is_success:
            logger.warning("Open Food Facts search HTTP %s for %r", response.status_code, query)
            return {
                "success": False,
                "cached": False,
                "timeout": False,
                "error": f"HTTP error {response.status_code}",
            }
        data = response.json()
        products = data.get("products") or []
        if not products:
            return {"success": False, "cached": False, "notFound": True, "error": "Product not found"}
        product = products[0]
        barcode = "".join(c for c in str(product.get("code") or "") if c.isdigit())
        category = _map_category(
            product.get("categories", "") or "",
            product.get("pnns_groups_1", "") or "",
        )
        mapped = {
            "barcode": barcode or None,
            "name": product.get("product_name") or product.get("generic_name") or "Unknown Product",
            "brand": (product.get("brands") or "").split(",")[0].strip() or None,
            "category": category,
            "imageUrl": product.get("image_url") or product.get("image_front_url"),
            "ingredients": product.get("ingredients_text"),
            "nutrition": None,
            "source": "openfoodfacts",
            "infoLastSynced": _now(),
        }
        if not _has_usable_product({"success": True, "product": mapped}):
            return {
                "success": False,
                "cached": False,
                "notFound": True,
                "error": "Product name missing or too short",
            }
        return {"success": True, "cached": False, "product": mapped}
    except httpx.TimeoutException:
        logger.warning("Open Food Facts name search timed out for %r", query)
        return {"success": False, "cached": False, "timeout": True, "error": "Request timed out"}
    except Exception as exc:
        logger.warning("Open Food Facts name search failed for %r: %s", query, exc)
        return {"success": False, "cached": False, "error": f"Failed to fetch: {exc}"}

