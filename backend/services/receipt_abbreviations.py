"""Expand common grocery-receipt abbreviations for display and name search."""

from __future__ import annotations

import re

# First matching token wins. Longer / more specific patterns should come first.
_REPLACEMENTS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bbest\s*choice\b", re.I), "Best Choice"),  # already expanded; normalize casing
    (re.compile(r"\bb/?c\b", re.I), "Best Choice"),
    (re.compile(r"\bfrz\b", re.I), "Frozen"),
    (re.compile(r"\bfzn\b", re.I), "Frozen"),
    (re.compile(r"\bshrd\b", re.I), "Shredded"),
    (re.compile(r"\bshred\b", re.I), "Shredded"),
)

_CHEESE = re.compile(
    r"\b(cheese|cheddar|mozzarella|provolone|colby|jack|parmesan)\b|"
    r"\bitalian\b.*\bshred|\bshred.*\bitalian",
    re.I,
)
_FROZEN = re.compile(r"\bfrozen|\bfrz\b|\bfzn\b", re.I)


def expand_receipt_name(name: str | None) -> str:
    value = " ".join(str(name or "").split())
    if not value:
        return ""
    for pattern, replacement in _REPLACEMENTS:
        value = pattern.sub(replacement, value)
    parts: list[str] = []
    for token in value.split(" "):
        if token.lower() in {"and", "of", "with"}:
            parts.append(token.lower())
        elif token:
            parts.append(token[:1].upper() + token[1:].lower())
    return " ".join(parts)


def infer_brand(name: str | None, brand: str | None = None) -> str | None:
    if brand and str(brand).strip():
        return str(brand).strip()
    expanded = expand_receipt_name(name)
    if expanded.lower().startswith("best choice"):
        return "Best Choice"
    return None


def infer_category(name: str | None, category: str | None = None) -> str:
    current = (category or "").strip().lower()
    if current and current not in {"other", ""}:
        return current
    text = f"{name or ''} {expand_receipt_name(name)}"
    if _FROZEN.search(text or ""):
        return "frozen"
    if _CHEESE.search(text or ""):
        return "dairy"
    return current or "other"


def polish_receipt_item(item: dict) -> dict:
    """Fill brand/category and expand abbreviated names when the catalog title is sparse."""
    receipt_name = item.get("name") or ""
    expanded = expand_receipt_name(receipt_name)
    brand = infer_brand(receipt_name, item.get("brand"))
    if brand and not item.get("brand"):
        item["brand"] = brand
    item["category"] = infer_category(receipt_name, item.get("category"))
    # Prefer the expanded receipt/catalog name when we only had a short abbreviation.
    if expanded and expanded.lower() != receipt_name.lower():
        item["name"] = expanded
    return item
