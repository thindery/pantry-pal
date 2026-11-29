"""Synthetic grocery-receipt text fixtures (not real customer receipts)."""

from backend.services.receipt_ocr import parse_receipt_lines


FIXTURE = """
CITY MARKET
123 MAIN ST

SPRITE                    3.48 F
BLACK STICK CAN           2.29 F
PLU 4053 LEMONS 2 @ 0.48
2.00 @ 0.48               0.96 F
400123456789 MILK         4.29 F

CHIPS
012345678901              1.50 F

SUBTOTAL                 12.52
TAX                       0.82
TOTAL                    13.34
VISA                     13.34
THANK YOU
"""


def _by_name(items: list[dict]) -> dict[str, dict]:
    return {item["name"].lower(): item for item in items}


def test_parse_grocery_abbreviations_tax_flags_plu_and_qty_at():
    items = parse_receipt_lines(FIXTURE)
    names = [item["name"].lower() for item in items]
    found = _by_name(items)

    assert "sprite" in names
    assert found["sprite"]["price"] == 3.48
    assert "black stick can" in names
    assert found["black stick can"]["price"] == 2.29
    assert "lemons" in names
    assert found["lemons"]["quantity"] == 2.0
    assert found["lemons"]["price"] == 0.96
    assert "milk" in names
    assert found["milk"]["price"] == 4.29
    # Name on one line, SKU + price on the next.
    assert "chips" in names
    assert found["chips"]["price"] == 1.50

    skipped = " ".join(names)
    assert "subtotal" not in skipped
    assert "total" not in skipped
    assert "tax" not in skipped
    assert "visa" not in skipped
    assert "thank you" not in skipped


def test_parse_skips_blank_and_short_lines():
    assert parse_receipt_lines("\\nA\\n  \\n") == []


CASHSAVER_STYLE = """
CHERRY COKE 6PK
4900007596                 3.48 F
FOLGERS BLACK SILK
2550030439                 8.98 F
PLU 4053 LEMONS 2 @ 0.48
0.96 F
"""


def test_parse_extracts_ten_digit_upc_and_skips_short_plu():
    items = parse_receipt_lines(CASHSAVER_STYLE)
    found = {item["name"].lower(): item for item in items}
    assert found["cherry coke 6pk"]["upc"] == "4900007596"
    assert found["cherry coke 6pk"]["price"] == 3.48
    assert found["folgers black silk"]["upc"] == "2550030439"
    assert "lemons" in found
    assert found["lemons"]["upc"] == "4053"



def test_skips_non_item_lines_cost_plus_deposits_and_fees():
    # (d) coupons, discounts, deposits, bag fees, tax, totals, COST PLUS markup.
    text = """
SPRITE                    3.48 F
COST PLUS 10%             5.21 F
BOTTLE DEPOSIT            0.10 T
BAG FEE                   0.08 T
COUPON SAVE               -1.00
SUBTOTAL                 12.52
TAX                       0.82
TOTAL                    13.34
"""
    items = parse_receipt_lines(text)
    names = [item["name"].lower() for item in items]
    assert names == ["sprite"]
    assert items[0]["price"] == 3.48


def test_quantity_at_price_sets_qty_two():
    # (e) "2 @ 0.48" → quantity 2
    items = parse_receipt_lines("LEMONS 2 @ 0.48          0.96 F")
    assert len(items) == 1
    assert items[0]["name"].lower() == "lemons"
    assert items[0]["quantity"] == 2.0
    assert items[0]["price"] == 0.96
