"""Receipt OCR service using pytesseract + Pillow."""

from __future__ import annotations

import base64
import io
import re
from typing import Any

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "produce": ["apple", "banana", "lettuce", "tomato", "onion"],
    "dairy": ["milk", "cheese", "yogurt", "butter", "egg"],
    "meat": ["chicken", "beef", "pork", "turkey", "bacon"],
    "frozen": ["frozen", "ice cream", "pizza"],
    "beverages": ["water", "soda", "juice", "coffee", "tea"],
    "pantry": ["pasta", "rice", "bread", "cereal", "flour"],
    "snacks": ["chip", "cracker", "cookie", "candy"],
}


def detect_category(name: str) -> str:
    lower = name.lower()
    for category, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in lower for kw in keywords):
            return category
    return "other"


_SKIP_LINE = re.compile(
    r"\b(subtotal|sub\s*total|total|tax|balance|change|payment|tender|"
    r"debit|credit|visa|mastercard|cash|savings?|you\s*saved|coupon|"
    r"discount|amount\s*due|thank\s*you|cashier|register|invoice|"
    r"receipt\s*#|member|bottle\s*deposit|\bcrv\b|bag\s*(fee|charge|tax)|"
    r"cost\s*plus|plus\s*\d+\s*%|surcharge)\b",
    re.I,
)


def is_non_item_text(text: str | None) -> bool:
    """True for coupons, totals, deposits, bag fees, 'COST PLUS 10%', etc."""
    value = (text or "").strip()
    if not value:
        return False
    return bool(_SKIP_LINE.search(value))
_PRICE = re.compile(r"\$?(\d+\.\d{2})\s*[A-Za-z]?\s*$")
_QTY_AT = re.compile(r"(\d+(?:\.\d+)?)\s*@\s*\$?(\d+\.\d{2})")
_SKU_PREFIX = re.compile(r"^(?:PLU|SKU|#)?\s*\d{4,14}\s+", re.I)
_CODE = re.compile(r"(?:(?:PLU|SKU|#)\s*)?(\d{8,14})\b", re.I)


_TRAILING_QTY_AT = re.compile(r"\d+(?:\.\d+)?\s*@\s*$")



_PLU_CODE = re.compile(r"(?:PLU\s*)?(\d{4,5})\b", re.I)


def _extract_upc(*texts: str) -> str | None:
    """Return a printed retail UPC (8–14 digits) or a 4–5 digit produce PLU."""
    from backend.services.barcode_service import is_random_weight_code, receipt_barcode_candidates
    from backend.services.plu_service import lookup_plu

    for text in texts:
        if not text:
            continue
        for match in _CODE.finditer(text):
            raw = match.group(1)
            if receipt_barcode_candidates(raw) or is_random_weight_code(raw):
                return raw
        for match in _PLU_CODE.finditer(text):
            raw = match.group(1)
            if lookup_plu(raw):
                return raw
    return None


def _clean_item_name(name: str) -> str:
    name = _SKU_PREFIX.sub("", name)
    name = _QTY_AT.sub("", name)
    name = _TRAILING_QTY_AT.sub("", name)
    return name.strip(" -*:")[:80]


def parse_receipt_lines(text: str) -> list[dict[str, Any]]:
    """Parse OCR text from grocery receipts, including tax flags and qty @ price."""
    items: list[dict[str, Any]] = []
    pending_name = ""
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or len(line) < 3 or _SKIP_LINE.search(line):
            if line and _SKIP_LINE.search(line):
                pending_name = ""
            continue
        price_match = _PRICE.search(line)
        if not price_match:
            cleaned = _clean_item_name(line)
            if len(cleaned) > 2 and not cleaned.isdigit():
                pending_name = cleaned
            continue
        name = _clean_item_name(line[: price_match.start()])
        if len(name) < 3 and pending_name:
            name = pending_name
        upc = _extract_upc(line, pending_name)
        pending_name = ""
        if len(name) < 3:
            continue
        qty_at = _QTY_AT.search(line)
        quantity = float(qty_at.group(1)) if qty_at else 1.0
        if not (0 < quantity <= 1000):
            quantity = 1.0
        unit_price = float(qty_at.group(2)) if qty_at else None
        line_price = float(price_match.group(1))
        # "2 @ 0.48" / "2 @ 0.48  0.96": prefer a distinct line total, else qty * unit.
        if qty_at and abs(line_price - unit_price) < 0.001 and quantity > 1:
            price = round(unit_price * quantity, 2)
        else:
            price = line_price
        if unit_price is None and quantity > 1:
            unit_price = round(price / quantity, 2)
        elif unit_price is None:
            unit_price = price
        raw_line = line
        items.append(
            {
                "name": name,
                "quantity": quantity,
                "unit": "units",
                "category": detect_category(name),
                "price": price,
                "unitPrice": unit_price,
                "upc": upc,
                "rawLine": raw_line,
                "confidence": 75,
            }
        )
    return items


def scan_receipt_image(base64_image: str) -> dict[str, Any]:
    try:
        from PIL import Image, ImageEnhance, ImageFilter
        import pytesseract
    except ImportError as exc:
        raise RuntimeError(f"OCR dependencies not available: {exc}") from exc

    image_buffer = base64.b64decode(base64_image)
    image = Image.open(io.BytesIO(image_buffer)).convert("L")
    image = ImageEnhance.Contrast(image).enhance(1.5)
    image = image.filter(ImageFilter.SHARPEN)

    raw_text = pytesseract.image_to_string(image, lang="eng")
    items = parse_receipt_lines(raw_text)

    store = None
    for line in raw_text.splitlines()[:5]:
        if line.strip() and not re.search(r"\d+\.\d{2}", line):
            store = line.strip()[:50]
            break

    total_match = re.search(r"total[:\s]*\$?(\d+\.\d{2})", raw_text, re.I)
    total = float(total_match.group(1)) if total_match else None

    return {
        "items": items,
        "store": store,
        "total": total,
        "rawText": raw_text,
        "confidence": 80 if items else 40,
    }