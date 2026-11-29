"""Receipt-printed UPC reconstruction and related code rules."""

from backend.services.barcode_service import (
    barcode_variants,
    expand_upc_e,
    gtin_check_digit,
    is_random_weight_code,
    receipt_barcode_candidates,
)
from backend.services.receipt_code_map import normalize_store_key


def test_cashsaver_cherry_coke_ten_digit_reconstructs_upc_a():
    # Receipt prints 4900007596; real UPC-A is 049000075960 (Cherry Coke).
    assert receipt_barcode_candidates("4900007596") == ["049000075960"]
    assert gtin_check_digit("04900007596") == "0"
    assert "0049000075960" in barcode_variants("049000075960")


def test_cashsaver_folgers_coffee_ten_digit_reconstructs_upc_a():
    # Receipt prints 2550030439; real UPC-A is 025500304397 (Folgers).
    assert receipt_barcode_candidates("2550030439") == ["025500304397"]
    assert gtin_check_digit("02550030439") == "7"
    assert "0025500304397" in barcode_variants("025500304397")


def test_eleven_digit_body_gets_check_digit():
    assert receipt_barcode_candidates("04900007596") == ["049000075960"]
    assert receipt_barcode_candidates("02550030439") == ["025500304397"]


def test_eleven_digit_upc_without_leading_zero_but_with_check():
    # Printed 11 digits: dropped leading 0, kept the check digit.
    assert "049000075960" in receipt_barcode_candidates("49000075960")
    assert "025500304397" in receipt_barcode_candidates("25500304397")


def test_full_upc_and_ean_pass_through():
    assert receipt_barcode_candidates("049000075960") == ["049000075960"]


def test_ean13_and_gtin14_normalize_to_upc_a():
    # (c) 13-digit EAN and 14-digit GTIN collapse to the UPC-A.
    assert receipt_barcode_candidates("0049000075960")[0] == "049000075960"
    assert "0049000075960" in receipt_barcode_candidates("0049000075960")
    assert receipt_barcode_candidates("00049000075960")[0] == "049000075960"


def test_upc_e_expands_to_upc_a():
    # (b) 8-digit UPC-E → UPC-A. Fixture matches frontend expandUpcE("01234565").
    assert expand_upc_e("01234565") == "012345000065"
    assert receipt_barcode_candidates("01234565") == ["012345000065"]
    assert expand_upc_e("01234566") is None


def test_random_weight_price_embedded_codes_are_not_looked_up():
    # (a) In-store random-weight: leading 2 + item + price. Not a catalog UPC.
    # 2 + 5-digit item 12345 + 5-digit price 01299 + check would be 12 digits.
    assert is_random_weight_code("212345012993") is True
    assert receipt_barcode_candidates("212345012993") == []
    assert is_random_weight_code("0212345012993") is True  # EAN-13 form
    assert receipt_barcode_candidates("0212345012993") == []
    # 10-digit CashSaver Folgers must still reconstruct, not be treated as RW.
    assert is_random_weight_code("2550030439") is False
    assert receipt_barcode_candidates("2550030439") == ["025500304397"]


def test_short_plus_are_skipped_for_upc_lookup():
    assert receipt_barcode_candidates("4053") == []
    assert receipt_barcode_candidates("12345") == []
    assert receipt_barcode_candidates("PLU 4053") == []
    assert receipt_barcode_candidates("") == []
    assert receipt_barcode_candidates(None) == []


def test_ignores_non_digits_and_strips_wrappers():
    assert receipt_barcode_candidates("SKU 4900007596") == ["049000075960"]


def test_store_key_normalization():
    # (h) mappings are keyed by a stable store slug.
    assert normalize_store_key("Cash Saver 417") == "cash saver 417"
    assert normalize_store_key("  CASH-SAVER   417 ") == "cash saver 417"
    assert normalize_store_key(None) == ""


def test_normalize_receipt_keeps_printed_upc():
    from backend.services.ai_providers.base import normalize_receipt

    result = normalize_receipt(
        "gemini",
        {
            "store": "Cash Saver",
            "total": 12.0,
            "items": [
                {"name": "Cherry Coke 6pk", "quantity": 1, "upc": "4900007596", "price": 3.48},
                {"name": "Lemons", "quantity": 2, "upc": "4053", "price": 0.96},
                {"name": "COST PLUS 10%", "quantity": 1, "price": 5.21},
            ],
        },
    )
    by_name = {item["name"].lower(): item for item in result["items"]}
    assert by_name["cherry coke 6pk"]["upc"] == "4900007596"
    assert by_name["lemons"]["upc"] == "4053"
    assert "cost plus 10%" not in by_name



def test_save_product_does_not_wipe_an_existing_image():
    from unittest.mock import patch
    from backend.services import barcode_service

    existing = {
        "barcode": "070038582427",
        "name": "Bc Italian fancy shred",
        "brand": "Best Choice",
        "category": "dairy",
        "imageUrl": "https://example.com/user-scan.jpg",
        "source": "openfoodfacts",
    }
    captured = {}

    class _Cur:
        def execute(self, sql, params=None):
            if params and len(params) >= 5:
                captured["image"] = params[4]
                captured["brand"] = params[2]

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    class _Conn:
        def cursor(self):
            return _Cur()

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    with patch("backend.services.barcode_service.get_product_by_barcode", return_value=existing), patch(
        "backend.services.barcode_service.db_connection", return_value=_Conn()
    ):
        barcode_service.save_product(
            {
                "barcode": "070038582427",
                "name": "Bc Italian fancy shred",
                "brand": None,
                "category": "other",
                "imageUrl": None,
                "source": "openfoodfacts",
            }
        )
    assert captured["image"] == "https://example.com/user-scan.jpg"
    assert captured["brand"] == "Best Choice"
