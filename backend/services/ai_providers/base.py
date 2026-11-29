"""Shared types for the receipt AI providers (PP-186)."""

from __future__ import annotations

import base64
import re
from typing import Any

# Failure kinds. "cap" = quota / rate limit / weekly cap (HTTP 402/429 or a
# quota-style message). Anything else that goes wrong is "error" or "timeout".
KIND_ERROR = "error"
KIND_TIMEOUT = "timeout"
KIND_CAP = "cap"
KIND_NOT_CONFIGURED = "not_configured"

PROVIDER_OLLAMA = "ollama"
PROVIDER_GEMINI = "gemini"
PROVIDER_GEMINI_PAID = "gemini_paid"
PROVIDERS = (PROVIDER_OLLAMA, PROVIDER_GEMINI, PROVIDER_GEMINI_PAID)
DEFAULT_PROVIDER = PROVIDER_OLLAMA
SELECTABLE_PROVIDERS = (PROVIDER_OLLAMA, PROVIDER_GEMINI)

RECEIPT_PROMPT = (
    "Read this grocery receipt photo. Store receipts are often abbreviated: "
    "SKU or PLU codes before or above the name, tax flags like F or T after "
    "the price (e.g. '3.48 F'), and quantity written as '2 @ 0.48'. Extract "
    "every purchased product line. Use the printed product name; if the name "
    "is missing, use a short description plus the SKU/PLU. For '2 @ 0.48', "
    "quantity is 2 and price is the line total if shown, otherwise 2 times "
    "0.48. Ignore tax, subtotal, total, savings, coupons, payments, change, "
    "bottle deposits, bag fees, 'COST PLUS 10%' (or similar markup) lines, "
    "and header/footer lines. Do not invent items. Return JSON only, with: "
    '"store" (string or null), "storeAddress" (string or null: the street '
    "address line from the header, if printed), \"storeZip\" (string or null: "
    "the 5-digit ZIP from the header address, if printed), \"receiptDate\" "
    "(string or null: the date printed on the receipt, as written), "
    '"total" (number or null), and "items" '
    "(array). Each item has: name (string, cleaned product name), quantity "
    "(number, default 1), unit (string, default \"units\"), category "
    "(one of produce, dairy, meat, frozen, beverages, pantry, snacks, other), "
    "price (number or null: the line total), unitPrice (number or null: the "
    "price of one unit; for '2 @ 0.48' this is 0.48), pricePerLb (number or "
    "null: dollars per pound when printed, e.g. 4.99/lb), and upc (string or "
    "null: the numeric product code printed on the line, such as a 10–12 digit "
    "SKU/UPC or a 4–5 digit produce PLU; copy the digits as printed, including "
    "leading zeros if shown)."
)

RECEIPT_JSON_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "store": {"type": ["string", "null"]},
        "storeAddress": {"type": ["string", "null"]},
        "storeZip": {"type": ["string", "null"]},
        "receiptDate": {"type": ["string", "null"]},
        "total": {"type": ["number", "null"]},
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "quantity": {"type": "number"},
                    "unit": {"type": "string"},
                    "category": {"type": "string"},
                    "price": {"type": ["number", "null"]},
                    "unitPrice": {"type": ["number", "null"]},
                    "pricePerLb": {"type": ["number", "null"]},
                    "upc": {"type": ["string", "null"]},
                },
                "required": ["name"],
            },
        },
    },
    "required": ["items"],
}

_CAP_WORDS = re.compile(
    r"quota|rate.?limit|usage.?limit|weekly|too many requests|exceeded|resource_exhausted|credits|upgrade",
    re.I,
)


class ProviderError(Exception):
    """A provider failed. `kind` drives the fallback decision; message never holds secrets."""

    def __init__(self, provider: str, kind: str, detail: str = "") -> None:
        super().__init__(f"{provider}:{kind}:{detail}")
        self.provider = provider
        self.kind = kind
        self.detail = detail


def classify_http_failure(provider: str, status: int, body_text: str) -> ProviderError:
    """Turn a non-2xx response into a ProviderError. 402/429 and quota-style text are caps."""
    if status in (402, 429):
        return ProviderError(provider, KIND_CAP, f"http_{status}")
    if status in (403, 503) and _CAP_WORDS.search(body_text[:500]):
        return ProviderError(provider, KIND_CAP, f"http_{status}")
    return ProviderError(provider, KIND_ERROR, f"http_{status}")


def sniff_mime(image_b64: str) -> str:
    head = base64.b64decode(image_b64[:48] + "=" * (-len(image_b64[:48]) % 4))[:12]
    if head.startswith(b"\x89PNG"):
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    return "image/jpeg"


_CATEGORIES = {"produce", "dairy", "meat", "frozen", "beverages", "pantry", "snacks", "other"}


def _num(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.replace("$", "").strip())
        except ValueError:
            return None
    return None


def normalize_receipt(provider: str, data: Any) -> dict[str, Any]:
    """Validate model JSON and map it to the same shape the OCR path returns.

    Anything that is not an object with an `items` list is a provider failure,
    so the caller can fall back. An empty `items` list is also treated as a
    soft miss by the caller, which tries the next provider.
    """
    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        raise ProviderError(provider, KIND_ERROR, "bad_shape")
    from backend.services.receipt_ocr import detect_category

    items: list[dict[str, Any]] = []
    for raw in data["items"][:100]:
        if not isinstance(raw, dict):
            continue
        name = str(raw.get("name") or "").strip()[:80]
        if len(name) < 2:
            continue
        from backend.services.receipt_ocr import is_non_item_text

        if is_non_item_text(name):
            continue
        category = str(raw.get("category") or "").strip().lower()
        if category not in _CATEGORIES:
            category = detect_category(name)
        qty = _num(raw.get("quantity"))
        upc = None
        for key in ("upc", "barcode", "sku"):
            digits = "".join(c for c in str(raw.get(key) or "") if c.isdigit())
            if digits:
                upc = digits[:14]
                break
        unit_price = _num(raw.get("unitPrice") or raw.get("unit_price"))
        price_per_lb = _num(raw.get("pricePerLb") or raw.get("price_per_lb"))
        items.append(
            {
                "name": name,
                "quantity": qty if qty and 0 < qty <= 1000 else 1,
                "unit": (str(raw.get("unit") or "units").strip()[:20]) or "units",
                "category": category,
                "price": _num(raw.get("price")),
                "unitPrice": unit_price,
                "pricePerLb": price_per_lb,
                "upc": upc,
                "confidence": 85,
            }
        )
    store = data.get("store")
    store_address = data.get("storeAddress") or data.get("store_address")
    store_zip = data.get("storeZip") or data.get("store_zip")
    receipt_date = data.get("receiptDate") or data.get("receipt_date")
    return {
        "items": items,
        "store": str(store).strip()[:50] if isinstance(store, str) and store.strip() else None,
        "storeAddress": str(store_address).strip()[:200] if isinstance(store_address, str) and store_address.strip() else None,
        "storeZip": str(store_zip).strip()[:10] if isinstance(store_zip, str) and store_zip.strip() else None,
        "receiptDate": str(receipt_date).strip()[:40] if isinstance(receipt_date, str) and str(receipt_date).strip() else None,
        "total": _num(data.get("total")),
        "rawText": "",
        "confidence": 85 if items else 40,
    }
