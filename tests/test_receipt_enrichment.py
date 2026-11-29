"""Synthetic receipt enrichment against the product lookup chain (no customer photos)."""

from __future__ import annotations

import asyncio
from unittest.mock import AsyncMock, patch

from backend.services import receipt_enrichment


CHERRY_COKE = {
    "barcode": "049000075960",
    "name": "Cherry flavored 6 pack",
    "brand": "Coca-Cola",
    "category": "beverages",
    "imageUrl": "https://images.openfoodfacts.org/images/products/cherry.jpg",
    "source": "openfoodfacts",
}
FOLGERS = {
    "barcode": "025500304397",
    "name": "Black silk",
    "brand": "Folgers",
    "category": "beverages",
    "imageUrl": "https://images.openfoodfacts.org/images/products/folgers.jpg",
    "source": "upcitemdb",
}
SPRITE = {
    "barcode": "049000028911",
    "name": "Sprite",
    "brand": "Coca-Cola",
    "category": "beverages",
    "imageUrl": "https://images.openfoodfacts.org/images/products/sprite.jpg",
    "source": "openfoodfacts",
}

SYNTHETIC_ITEMS = [
    {"name": "Cherry Coke 6pk", "quantity": 1, "unit": "units", "category": "beverages", "price": 3.48, "upc": "4900007596"},
    {"name": "Folgers Black Silk", "quantity": 1, "unit": "units", "category": "other", "price": 5.99, "upc": "2550030439"},
    {"name": "Lemons", "quantity": 2, "unit": "units", "category": "produce", "price": 0.96, "upc": "4053"},
    {"name": "Sprite", "quantity": 1, "unit": "units", "category": "beverages", "price": 3.48},
    {"name": "Mystery Loaf", "quantity": 1, "unit": "units", "category": "pantry", "price": 2.00},
    {"name": "Ground Beef", "quantity": 1, "unit": "lb", "category": "other", "price": 7.49, "upc": "212345012993"},
    {"name": "COST PLUS 10%", "quantity": 1, "unit": "units", "category": "other", "price": 5.21},
]


def _cache_get(barcode, max_age_days=None):
    del max_age_days
    if barcode in {"049000075960", "0049000075960"}:
        return CHERRY_COKE
    return None


async def _external(barcode: str):
    if barcode in {"025500304397", "0025500304397"}:
        return {"success": True, "cached": False, "product": FOLGERS}
    return {"success": False, "cached": False, "notFound": True, "error": "Product not found"}


async def _name_search(name: str):
    if "sprite" in name.lower():
        return {"success": True, "cached": False, "product": SPRITE}
    return {
        "success": True,
        "cached": False,
        "product": {
            "barcode": "000000000000",
            "name": "Unrelated Frozen Pizza",
            "brand": "Totino's",
            "category": "frozen",
            "imageUrl": "https://example.com/pizza.jpg",
            "source": "openfoodfacts",
        },
    }


def test_enrichment_covers_upc_plu_random_weight_and_name_fallback():
    with patch("backend.services.barcode_service.get_cached_product", side_effect=_cache_get), patch(
        "backend.services.barcode_service.lookup_external_product",
        new=AsyncMock(side_effect=_external),
    ) as external, patch(
        "backend.services.barcode_service.search_open_food_facts_by_name",
        new=AsyncMock(side_effect=_name_search),
    ), patch("backend.services.barcode_service.save_product") as save_product, patch(
        "backend.services.receipt_code_map.get_mapped_upc",
        return_value=None,
    ), patch("backend.services.receipt_code_map.save_code_mapping") as save_map:
        items = asyncio.run(
            receipt_enrichment.enrich_receipt_items(
                SYNTHETIC_ITEMS, store="Cash Saver 417", deadline_seconds=5
            )
        )

    names = [item["name"].lower() for item in items]
    assert "cost plus 10%" not in names

    cherry = next(item for item in items if item.get("barcode") == "049000075960")
    coffee = next(item for item in items if item.get("barcode") == "025500304397")
    lemons = next(item for item in items if item.get("matchSource") == "plu")
    sprite = next(item for item in items if item.get("matchSource") == "name_search")
    mystery = next(item for item in items if "mystery" in item["name"].lower())
    beef = next(item for item in items if "beef" in item["name"].lower())

    assert cherry["brand"] == "Coca-Cola" and cherry["imageUrl"] and cherry["matchSource"] == "cache"
    assert coffee["brand"] == "Folgers" and coffee["imageUrl"] and coffee["matchSource"] == "upcitemdb"
    save_product.assert_any_call(FOLGERS)

    # (f)/(PLU) 4053 → Lemons, produce, no invented photo
    assert lemons["name"] == "Lemons"
    assert lemons["category"] == "produce"
    assert lemons.get("imageUrl") is None
    assert lemons["plu"] == "4053"

    # (g) no-code Sprite matches OFF name search; Mystery Loaf keeps receipt name
    assert sprite["imageUrl"] and sprite["brand"] == "Coca-Cola"
    assert mystery["name"] == "Mystery Loaf"
    assert mystery.get("matchSource") is None

    # (a) random-weight keeps receipt name, is not looked up, gets meat/deli category
    assert beef["name"] == "Ground Beef"
    assert beef["matchSource"] == "random_weight"
    assert beef["category"] == "meat"
    assert beef.get("barcode") is None
    looked_up = [call.args[0] for call in external.call_args_list]
    assert all(not str(code).startswith("212345") for code in looked_up)

    # (h) successful UPC matches are stored per store for the printed code
    saved = {(call.args[0], call.args[1], call.args[2]) for call in save_map.call_args_list}
    assert ("Cash Saver 417", "4900007596", "049000075960") in saved
    assert ("Cash Saver 417", "2550030439", "025500304397") in saved


def test_enrichment_uses_cached_receipt_code_mapping():
    # (h) a prior printed-code → UPC mapping is used instead of recomputing only,
    # and then resolved from the product cache.
    def cache_get(barcode, max_age_days=None):
        del max_age_days
        if barcode in {"049000075960", "0049000075960"}:
            return CHERRY_COKE
        return None

    with patch("backend.services.barcode_service.get_cached_product", side_effect=cache_get), patch(
        "backend.services.barcode_service.lookup_external_product",
        new=AsyncMock(side_effect=AssertionError("should not hit external")),
    ), patch(
        "backend.services.receipt_code_map.get_mapped_upc",
        return_value="049000075960",
    ), patch("backend.services.receipt_code_map.save_code_mapping"):
        items = asyncio.run(
            receipt_enrichment.enrich_receipt_items(
                [{"name": "Coke", "quantity": 1, "upc": "4900007596"}],
                store="Cash Saver 417",
                deadline_seconds=5,
            )
        )
    assert items[0]["barcode"] == "049000075960"
    assert items[0]["name"] == "Cherry flavored 6 pack"
    assert items[0]["imageUrl"]


def test_organic_plu_enrichment():
    items = asyncio.run(
        receipt_enrichment.enrich_receipt_items(
            [{"name": "LEMONS", "quantity": 2, "upc": "94053", "category": "other"}],
            deadline_seconds=1,
        )
    )
    assert items[0]["name"] == "Organic Lemons"
    assert items[0]["category"] == "produce"
    assert items[0]["matchSource"] == "plu"



def test_rate_limited_lookup_is_retried_and_siblings_are_not_dropped():
    """A 429 on the veggie-tray UPC should retry once and still keep other hits."""
    tray = {
        "barcode": "030223060444",
        "name": "Cool Times Vegetable Tray",
        "brand": "Cool Times",
        "category": "produce",
        "imageUrl": "https://images.openfoodfacts.org/images/products/tray.jpg",
        "source": "openfoodfacts",
    }
    calls = {"n": 0}

    def cache_get(barcode, max_age_days=None):
        del max_age_days
        if barcode in {"049000075960", "0049000075960"}:
            return CHERRY_COKE
        return None

    async def external(barcode: str):
        if barcode in {"030223060444", "0030223060444"}:
            calls["n"] += 1
            if calls["n"] == 1:
                return {"success": False, "cached": False, "rateLimited": True, "error": "Rate limit"}
            return {"success": True, "cached": False, "product": tray}
        return {"success": False, "cached": False, "notFound": True, "error": "Product not found"}

    items = [
        {"name": "Cherry Coke 6pk", "quantity": 1, "upc": "4900007596"},
        {"name": "GT VEGGIE TRAY", "quantity": 1, "upc": "3022306044", "category": "produce"},
    ]
    with patch("backend.services.barcode_service.get_cached_product", side_effect=cache_get), patch(
        "backend.services.barcode_service.lookup_external_product",
        new=AsyncMock(side_effect=external),
    ), patch("backend.services.barcode_service.save_product"), patch(
        "backend.services.receipt_code_map.get_mapped_upc", return_value=None
    ), patch("backend.services.receipt_code_map.save_code_mapping"), patch(
        "backend.services.receipt_enrichment.RATE_LIMIT_RETRY_SECONDS", 0
    ):
        out = asyncio.run(receipt_enrichment.enrich_receipt_items(items, store="Cash Saver 417", deadline_seconds=5))

    assert calls["n"] >= 2
    tray_item = next(item for item in out if "tray" in item["name"].lower() or item.get("barcode") == "030223060444")
    assert tray_item["imageUrl"]
    assert tray_item["name"] == "Cool Times Vegetable Tray"
    cherry = next(item for item in out if item.get("barcode") == "049000075960")
    assert cherry["imageUrl"]


def test_name_search_does_not_attach_a_different_products_photo():
    """Italian cheese UPC has no photo; a mozzarella sibling must not fill it."""
    italian = {
        "barcode": "070038582427",
        "name": "Bc Italian fancy shred",
        "brand": None,
        "category": "other",
        "imageUrl": None,
        "source": "openfoodfacts",
    }
    mozzarella = {
        "barcode": "0070038362036",
        "name": "Fancy Shredded Low-Moisture Part-Skim Mozzarella Cheese",
        "brand": "Best Choice",
        "category": "dairy",
        "imageUrl": "https://images.openfoodfacts.org/images/products/mozz.jpg",
        "source": "openfoodfacts",
    }

    def cache_get(barcode, max_age_days=None):
        del max_age_days
        if barcode in {"070038582427", "0070038582427"}:
            return italian
        return None

    async def name_search(name: str):
        del name
        return {"success": True, "cached": False, "product": mozzarella}

    with patch("backend.services.barcode_service.get_cached_product", side_effect=cache_get), patch(
        "backend.services.barcode_service.lookup_external_product",
        new=AsyncMock(return_value={"success": True, "cached": False, "product": italian}),
    ), patch(
        "backend.services.barcode_service.search_open_food_facts_by_name",
        new=AsyncMock(side_effect=name_search),
    ), patch("backend.services.barcode_service.save_product"), patch(
        "backend.services.receipt_code_map.get_mapped_upc", return_value=None
    ), patch("backend.services.receipt_code_map.save_code_mapping"):
        out = asyncio.run(
            receipt_enrichment.enrich_receipt_items(
                [{"name": "Bc Italian fancy shred", "quantity": 1, "upc": "7003858242"}],
                deadline_seconds=5,
            )
        )
    item = out[0]
    assert item["barcode"] == "070038582427"
    assert not item.get("imageUrl")
    assert item["brand"] == "Best Choice"
    assert "Best Choice" in item["name"]
    assert item["category"] == "dairy"


def test_search_codes_match_accepts_ean_variant_only():
    assert receipt_enrichment._search_codes_match("070038582427", "0070038582427") is True
    assert receipt_enrichment._search_codes_match("070038582427", "0070038362036") is False
