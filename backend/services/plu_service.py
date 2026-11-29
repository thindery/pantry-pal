"""Local IFPS produce PLU lookup (4–5 digit codes; not in UPC databases)."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

_DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "ifps_plus.json"


@lru_cache(maxsize=1)
def plu_map() -> dict[str, dict[str, str]]:
    return json.loads(_DATA_PATH.read_text())


def normalize_plu(raw: str | None) -> Optional[tuple[str, bool]]:
    """Return (base 4-digit PLU, organic) or None.

    4-digit codes are conventional IFPS PLUs. A leading 9 marks organic
    (94053 → 4053 organic). A leading 8 is the legacy GMO prefix and is
    stripped to the base code without an organic flag. Native 5-digit
    PLUs in the map are used as-is.
    """
    digits = "".join(c for c in (raw or "") if c.isdigit())
    if len(digits) == 4:
        return (digits, False)
    if len(digits) == 5:
        if digits[0] == "9":
            return (digits[1:], True)
        if digits[0] == "8":
            return (digits[1:], False)
        return (digits, False)
    return None


def lookup_plu(raw: str | None) -> Optional[dict[str, Any]]:
    parsed = normalize_plu(raw)
    if not parsed:
        return None
    base, organic = parsed
    entry = plu_map().get(base)
    if not entry:
        return None
    name = entry["name"]
    if organic and not name.lower().startswith("organic "):
        name = f"Organic {name}"
    return {
        "plu": base,
        "printed": "".join(c for c in (raw or "") if c.isdigit()),
        "name": name,
        "category": entry.get("category") or "produce",
        "organic": organic,
        # Never invent a product photo; callers may show a produce icon.
        "imageUrl": entry.get("imageUrl") or None,
        "matchSource": "plu",
    }
