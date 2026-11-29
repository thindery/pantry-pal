"""Enrich receipt line items with product cache / Open Food Facts / UPCitemdb data."""

from __future__ import annotations

import asyncio
import logging
import re
import time
from typing import Any

from backend.services import barcode_service, plu_service, receipt_code_map
from backend.services.receipt_abbreviations import expand_receipt_name, polish_receipt_item
from backend.services.receipt_ocr import is_non_item_text

logger = logging.getLogger("pantry.receipt_enrichment")

ENRICH_CONCURRENCY = 3
ENRICH_DEADLINE_SECONDS = 12.0
NAME_SEARCH_MAX = 5
RATE_LIMIT_RETRY_SECONDS = 1.0
_NAME_TOKEN = re.compile(r"[a-z0-9]{3,}")


def _copy_item(item: dict[str, Any]) -> dict[str, Any]:
    return dict(item)


def _printed_code(item: dict[str, Any]) -> str | None:
    for key in ("upc", "barcode", "sku", "plu"):
        raw = item.get(key)
        if raw is None:
            continue
        digits = "".join(c for c in str(raw) if c.isdigit())
        if digits:
            return digits
    return None


def _name_tokens(name: str) -> set[str]:
    return set(_NAME_TOKEN.findall((name or "").lower()))


def names_compatible(receipt_name: str, product_name: str, brand: str | None = None) -> bool:
    """Require a shared token so a loose name search cannot overwrite the line."""
    left = _name_tokens(receipt_name)
    right = _name_tokens(product_name) | _name_tokens(brand or "")
    return bool(left and right and (left & right))


def _apply_product(
    item: dict[str, Any],
    product: dict[str, Any],
    *,
    source: str,
    require_name_overlap: bool = False,
) -> bool:
    name = product.get("name")
    if not barcode_service.is_usable_product_name(name):
        return False
    if require_name_overlap and not names_compatible(str(item.get("name") or ""), str(name), product.get("brand")):
        return False
    item["name"] = name
    if product.get("brand"):
        item["brand"] = product["brand"]
    if product.get("imageUrl"):
        item["imageUrl"] = product["imageUrl"]
    category = product.get("category")
    if category:
        item["category"] = category
    barcode = product.get("barcode") or None
    if barcode:
        item["barcode"] = barcode
        item["upc"] = barcode
    item["matchSource"] = source
    return True


def _apply_plu(item: dict[str, Any], hit: dict[str, Any]) -> None:
    item["name"] = hit["name"]
    item["category"] = hit.get("category") or "produce"
    item["plu"] = hit.get("plu")
    item["matchSource"] = "plu"
    # Only attach a real photo if the local map already has one; never invent.
    if hit.get("imageUrl"):
        item["imageUrl"] = hit["imageUrl"]
    else:
        item.pop("imageUrl", None)


def _apply_random_weight(item: dict[str, Any]) -> None:
    # Keep the receipt name. These codes embed price, so they are not catalog UPCs.
    item.pop("barcode", None)
    category = str(item.get("category") or "other").lower()
    if category in {"", "other"}:
        item["category"] = "meat"
    item["matchSource"] = "random_weight"


async def _call_external_lookup(
    code: str,
    semaphore: asyncio.Semaphore,
    stop: dict[str, bool],
    deadline: float,
) -> dict[str, Any] | None:
    async with semaphore:
        if time.monotonic() >= deadline:
            return None
        remaining = max(0.2, deadline - time.monotonic())
        try:
            return await asyncio.wait_for(
                barcode_service.lookup_external_product(code),
                timeout=remaining,
            )
        except asyncio.TimeoutError:
            logger.warning("receipt_enrich lookup timed out for %s", code)
            return None


async def _lookup_code(
    code: str,
    semaphore: asyncio.Semaphore,
    stop: dict[str, bool],
    deadline: float,
) -> dict[str, Any] | None:
    cached = barcode_service.get_cached_product(code, barcode_service.PRODUCT_CACHE_MAX_AGE_DAYS)
    if cached is None:
        cached = barcode_service.get_cached_product(code)
    cached_has_image = bool(cached and barcode_service._has_product_image(cached))
    if cached and cached_has_image:
        return {"product": cached, "source": "cache", "cached": True}

    # A cache hit with no photo should still try UPCitemdb/OFF for an image,
    # but a single 429 must not drop the name we already have.
    result = await _call_external_lookup(code, semaphore, stop, deadline)
    if result and result.get("rateLimited") and not stop.get("backed_off"):
        stop["backed_off"] = True
        logger.warning("receipt_enrich rate_limited code=%s; retrying once", code)
        delay = min(RATE_LIMIT_RETRY_SECONDS, max(0.0, deadline - time.monotonic()))
        if delay:
            await asyncio.sleep(delay)
        retried = await _call_external_lookup(code, semaphore, stop, deadline)
        if retried is not None:
            result = retried
    if result and result.get("rateLimited"):
        stop["rate_limited"] = True
        if cached:
            return {"product": cached, "source": "cache", "cached": True}
        return None
    product = result.get("product") if result and result.get("success") else None
    if not product or not barcode_service.is_usable_product_name(product.get("name")):
        if cached:
            return {"product": cached, "source": "cache", "cached": True}
        return None
    if cached:
        product = barcode_service._merge_catalog_product(cached, product)
    try:
        barcode_service.save_product(product)
    except Exception:
        logger.warning("receipt_enrich failed to cache product for %s", code, exc_info=True)
    filled_image = (not cached_has_image) and barcode_service._has_product_image(product)
    return {
        "product": product,
        "source": (product.get("source") or "external") if (filled_image or not cached) else "cache",
        "cached": bool(cached) and not filled_image,
    }


def _search_codes_match(known: str | None, found: str | None) -> bool:
    """True only when a name-search hit is the same GTIN, not a sibling product."""
    left = "".join(c for c in (known or "") if c.isdigit())
    right = "".join(c for c in (found or "") if c.isdigit())
    if not left or not right:
        return False
    return bool(set(barcode_service.barcode_variants(left)) & set(barcode_service.barcode_variants(right)))


async def _search_name(
    name: str,
    semaphore: asyncio.Semaphore,
    stop: dict[str, bool],
    deadline: float,
) -> dict[str, Any] | None:
    if time.monotonic() >= deadline:
        return None
    if stop.get("rate_limited"):
        return None
    async with semaphore:
        if time.monotonic() >= deadline:
            return None
        remaining = min(
            barcode_service.OPEN_FOOD_FACTS_SEARCH_TIMEOUT_SECONDS,
            max(0.2, deadline - time.monotonic()),
        )
        try:
            result = await asyncio.wait_for(
                barcode_service.search_open_food_facts_by_name(name),
                timeout=remaining,
            )
        except asyncio.TimeoutError:
            logger.warning("receipt_enrich name search timed out")
            return None
    if result.get("rateLimited"):
        stop["rate_limited"] = True
        return None
    product = result.get("product") if result.get("success") else None
    if not product:
        return None
    if product.get("barcode"):
        try:
            barcode_service.save_product(product)
        except Exception:
            logger.warning("receipt_enrich failed to cache name-search product", exc_info=True)
    return {"product": product, "source": "name_search", "cached": False}


def _line_outcome(item: dict[str, Any], printed: str | None) -> str:
    source = item.get("matchSource")
    if source == "plu":
        return "plu"
    if source == "random_weight":
        return "random_weight"
    if item.get("imageUrl"):
        return "ok"
    if source:
        return "ok_no_image"
    if printed:
        return "miss"
    return "no_code"


async def enrich_receipt_items(
    items: list[dict[str, Any]],
    *,
    store: str | None = None,
    deadline_seconds: float = ENRICH_DEADLINE_SECONDS,
) -> list[dict[str, Any]]:
    """Fill name/brand/image/category from the product lookup chain.

    Cache is checked first. External lookups run in parallel with a small
    concurrency cap and a hard deadline so a long receipt cannot stall the scan.
    """
    enriched = [
        _copy_item(item)
        for item in items
        if not is_non_item_text(str(item.get("name") or ""))
    ]
    if not enriched:
        return enriched

    deadline = time.monotonic() + deadline_seconds
    semaphore = asyncio.Semaphore(ENRICH_CONCURRENCY)
    stop = {"rate_limited": False, "backed_off": False}

    code_for_item: list[str | None] = []
    unique_codes: list[str] = []
    seen_codes: set[str] = set()
    printed_for_item: list[str | None] = []
    candidates_for_item: list[list[str]] = []
    skipped_plu = 0
    random_weight = 0
    plu_hits = 0

    for item in enriched:
        printed = _printed_code(item)
        printed_for_item.append(printed)
        if not printed:
            code_for_item.append(None)
            candidates_for_item.append([])
            continue

        plu_hit = plu_service.lookup_plu(printed)
        if plu_hit and len(printed) <= 5:
            _apply_plu(item, plu_hit)
            plu_hits += 1
            code_for_item.append(None)
            candidates_for_item.append([])
            continue

        if barcode_service.is_random_weight_code(printed):
            _apply_random_weight(item)
            random_weight += 1
            code_for_item.append(None)
            candidates_for_item.append([])
            continue

        mapped = receipt_code_map.get_mapped_upc(store, printed)
        candidates = [mapped] if mapped else barcode_service.receipt_barcode_candidates(printed)
        candidates_for_item.append(candidates)
        if printed and not candidates and not plu_hit:
            skipped_plu += 1
        code = candidates[0] if candidates else None
        code_for_item.append(code)
        if code and code not in seen_codes:
            seen_codes.add(code)
            unique_codes.append(code)

    hits: dict[str, dict[str, Any]] = {}
    if unique_codes:
        results = await asyncio.gather(
            *[_lookup_code(code, semaphore, stop, deadline) for code in unique_codes],
            return_exceptions=True,
        )
        for code, result in zip(unique_codes, results):
            if isinstance(result, Exception):
                logger.warning("receipt_enrich lookup failed for %s: %s", code, result)
                continue
            if result:
                hits[code] = result

    cache_hits = 0
    external_hits = 0
    for item, code, printed in zip(enriched, code_for_item, printed_for_item):
        if not code or code not in hits:
            continue
        hit = hits[code]
        if _apply_product(item, hit["product"], source=str(hit["source"])):
            if hit.get("cached"):
                cache_hits += 1
            else:
                external_hits += 1
            upc = item.get("barcode") or code
            if printed and upc:
                receipt_code_map.save_code_mapping(store, printed, str(upc))

    name_search_hits = 0
    # Same-barcode image fill: search brand+name only to fetch a photo for a
    # known UPC. A different product's photo is never used.
    need_image = [
        item
        for item in enriched
        if item.get("barcode") and not item.get("imageUrl") and (item.get("name") or "").strip()
    ]
    need_name = [
        item
        for item, code in zip(enriched, code_for_item)
        if not item.get("matchSource") and not code and not _printed_code(item) and (item.get("name") or "").strip()
    ][:NAME_SEARCH_MAX]
    if (need_image or need_name) and time.monotonic() < deadline:
        async def _query_for(item: dict[str, Any]) -> dict[str, Any] | None:
            query = expand_receipt_name(str(item.get("name") or ""))
            brand = item.get("brand")
            if brand and str(brand).lower() not in query.lower():
                query = f"{brand} {query}"
            return await _search_name(query, semaphore, stop, deadline)

        searches = await asyncio.gather(
            *[_query_for(item) for item in need_image + need_name],
            return_exceptions=True,
        )
        for item, result in zip(need_image + need_name, searches):
            if isinstance(result, Exception):
                logger.warning("receipt_enrich name search failed: %s", result)
                continue
            if not result:
                continue
            product = result["product"]
            if item.get("barcode"):
                if not _search_codes_match(str(item.get("barcode")), str(product.get("barcode") or "")):
                    continue
                if product.get("imageUrl"):
                    item["imageUrl"] = product["imageUrl"]
                    if product.get("brand") and not item.get("brand"):
                        item["brand"] = product["brand"]
                    name_search_hits += 1
                continue
            if _apply_product(
                item,
                product,
                source="name_search",
                require_name_overlap=True,
            ):
                name_search_hits += 1

    for item, printed, candidates in zip(enriched, printed_for_item, candidates_for_item):
        polish_receipt_item(item)
        logger.warning(
            "receipt_enrich line printed=%s candidates=%s source=%s outcome=%s has_image=%s",
            printed or "-",
            ",".join(candidates) if candidates else "-",
            item.get("matchSource") or "none",
            _line_outcome(item, printed),
            "1" if item.get("imageUrl") else "0",
        )

    matched = sum(1 for item in enriched if item.get("matchSource"))
    logger.warning(
        "receipt_enrich items=%d with_code=%d matched=%d cache=%d external=%d "
        "name_search=%d plu=%d random_weight=%d skipped_plu=%d rate_limited=%s",
        len(enriched),
        sum(1 for code in code_for_item if code),
        matched,
        cache_hits,
        external_hits,
        name_search_hits,
        plu_hits,
        random_weight,
        skipped_plu,
        stop["rate_limited"],
    )
    return enriched
