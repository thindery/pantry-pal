"""PP-261: unit price parsing, receipt-hash dedupe, k-anon, and price badges."""

from __future__ import annotations

from datetime import date, datetime, timezone
from unittest.mock import patch

from backend.services import price_history as ph
from backend.services.ai_providers.base import normalize_receipt


CHERRY = "049000075960"
FOLGERS = "025500304397"
LEMONS = "plu:4053"
ORGANIC_LEMONS = "plu:94053"


def test_ten_digit_receipt_codes_become_upc_a():
    assert ph.product_key_for_item({"upc": "4900007596"}) == CHERRY
    assert ph.product_key_for_item({"upc": "2550030439"}) == FOLGERS
    assert ph.product_key_for_item({"barcode": CHERRY}) == CHERRY


def test_plu_keys_keep_organic_distinct():
    assert ph.product_key_for_item({"upc": "4053", "matchSource": "plu", "plu": "4053"}) == LEMONS
    assert ph.product_key_for_item({"upc": "94053", "plu": "4053"}) == ORGANIC_LEMONS
    assert ph.product_key_for_item({"name": "Mystery loaf", "price": 2.00}) is None


def test_qty_at_uses_unit_price_not_line_total():
    item = {"name": "Lemons", "quantity": 2, "price": 0.96, "upc": "4053", "plu": "4053"}
    assert ph.unit_price_for_item(item) == 0.48
    item["unitPrice"] = 0.48
    assert ph.unit_price_for_item(item) == 0.48


def test_random_weight_skipped_unless_per_lb():
    beef = {
        "name": "Ground Beef",
        "quantity": 1.23,
        "price": 7.49,
        "upc": "212345012993",
        "unit": "lb",
    }
    assert ph.product_key_for_item(beef) is None
    assert ph.unit_price_for_item(beef) is None
    beef["pricePerLb"] = 4.99
    assert ph.unit_price_for_item(beef) == 4.99
    # Still no stable product key for a random-weight code.
    assert ph.product_key_for_item(beef) is None


def test_price_per_lb_from_raw_line():
    item = {
        "name": "Chicken",
        "quantity": 1.5,
        "price": 7.48,
        "unit": "lb",
        "upc": "4053",
        "plu": "4053",
        "rawLine": "CHICKEN 1.50 lb @ 4.99/lb    7.48",
    }
    assert ph.unit_price_for_item(item) == 4.99


def test_extract_zip_prefers_state_then_bare():
    assert ph.extract_zip5("CASH SAVER", "123 MAIN ST", "SPRINGFIELD MO 65802") == "65802"
    assert ph.extract_zip5("65804-1234") == "65804"
    assert ph.extract_zip5("no zip here", "4053") is None
    assert ph.zip3_of("65802") == "658"


def test_observation_zip_prefers_receipt_then_account_then_fallback():
    assert ph.resolve_observation_zip(
        receipt_address="Springfield MO 65802",
        account_zip="65804",
        fallback_zip="90210",
    ) == "65802"
    assert ph.resolve_observation_zip(
        receipt_address="Cash Saver",
        account_zip="65804",
        fallback_zip="90210",
    ) == "65804"
    assert ph.resolve_observation_zip(
        store_name="Cash Saver",
        fallback_zip="90210",
    ) == "90210"
    assert ph.resolve_observation_zip(store_name="Cash Saver") is None


def test_parse_receipt_dates():
    assert ph.parse_receipt_date("11/29/2026") == date(2026, 11, 29)
    assert ph.parse_receipt_date("11/29/26") == date(2026, 11, 29)
    assert ph.parse_receipt_date("2026-11-29") == date(2026, 11, 29)
    assert ph.parse_receipt_date("Nov 29, 2026") == date(2026, 11, 29)
    assert ph.parse_receipt_date("29 NOV 2026") == date(2026, 11, 29)
    assert ph.parse_receipt_date("not a date") is None


def test_receipt_hash_stable_and_changes_with_date_or_price():
    lines = [(CHERRY, 3.48, 1.0), (LEMONS, 0.48, 2.0)]
    a = ph.receipt_content_hash(store_name="Cash Saver", receipt_date=date(2026, 11, 29), lines=lines)
    b = ph.receipt_content_hash(store_name="  cash   saver ", receipt_date=date(2026, 11, 29), lines=list(reversed(lines)))
    assert a == b
    c = ph.receipt_content_hash(store_name="Cash Saver", receipt_date=date(2026, 11, 30), lines=lines)
    assert a != c
    d = ph.receipt_content_hash(store_name="Cash Saver", receipt_date=date(2026, 11, 29), lines=[(CHERRY, 3.99, 1.0), (LEMONS, 0.48, 2.0)])
    assert a != d


def _row(user, price, when, zip5="65802"):
    observed = when if isinstance(when, datetime) else datetime(when.year, when.month, when.day, tzinfo=timezone.utc)
    return {
        "user_id": user,
        "unit_price": price,
        "quantity": 1,
        "unit": "units",
        "store_name": "Cash Saver",
        "store_zip": zip5,
        "zip3": zip5[:3] if zip5 else None,
        "observed_at": observed,
        "product_key": CHERRY,
    }


def test_k_anon_hides_aggregates_below_three_users():
    day = date(2026, 11, 24)
    two = [_row("u1", 3.48, day), _row("u2", 3.99, day), _row("u1", 3.50, day)]
    assert ph.weekly_aggregates(two, "65802") == []
    level, prices, users = ph.choose_pool(two, "65802")
    assert level is None
    assert users == 2
    assert ph.badge_for_price(3.48, prices, users) is None

    three = two + [_row("u3", 3.79, day)]
    weeks = ph.weekly_aggregates(three, "65802")
    assert len(weeks) == 1
    assert weeks[0]["areaLevel"] == "zip5"
    assert weeks[0]["zip5"]["count"] == 4
    assert weeks[0]["national"]["count"] == 4


def test_k_anon_falls_back_from_zip5_to_zip3_to_national():
    day = date(2026, 11, 24)
    rows = [
        _row("a", 3.00, day, "65802"),
        _row("b", 3.10, day, "65804"),
        _row("c", 3.20, day, "65807"),
        _row("d", 4.00, day, "90210"),
        _row("e", 4.10, day, "10001"),
        _row("f", 4.20, day, "60601"),
    ]
    # ZIP5 65802 has only 1 user.
    level, prices, users = ph.choose_pool(rows, "65802")
    assert level == "zip3"
    assert users == 3
    assert sorted(prices) == [3.00, 3.10, 3.20]
    # A ZIP with no local/zip3 neighbors uses national.
    level, prices, users = ph.choose_pool(rows, "99999")
    assert level == "national"
    assert users == 6


def test_public_mine_never_includes_other_users():
    day = date(2026, 11, 24)
    rows = [_row("me", 3.48, day), _row("other", 9.99, day)]
    mine = ph.public_mine(rows, "me")
    assert len(mine) == 1
    assert mine[0]["unitPrice"] == 3.48
    assert "user_id" not in mine[0]
    dumped = str(mine)
    assert "other" not in dumped
    assert "user_id" not in dumped


def test_badge_thresholds():
    # 10 prices, median 10.00, p10 around 8.2
    prices = [8.0, 8.5, 9.0, 9.5, 10.0, 10.0, 10.5, 11.0, 11.5, 12.0]
    users = 5
    great = ph.badge_for_price(8.0, prices, users)
    assert great["level"] == "great"
    # 15% below median (8.50) is also Great even if not at p10.
    also_great = ph.badge_for_price(8.50, prices, users)
    assert also_great["level"] == "great"
    good = ph.badge_for_price(9.50, prices, users)
    assert good["level"] == "good"
    assert good["deltaPct"] == -5.0
    typical = ph.badge_for_price(10.00, prices, users)
    assert typical["level"] == "typical"
    high = ph.badge_for_price(11.00, prices, users)
    assert high["level"] == "high"
    # Not enough users: no badge, even with many prices from 2 people.
    assert ph.badge_for_price(8.0, prices, 2) is None


def test_p10_great_requires_five_observations():
    # 3 prices, median 10; 9.00 is 10% below (Good). With 5+ observations,
    # 9.00 could be at or under p10 and count as Great — not with only 3.
    prices = [9.0, 10.0, 11.0]
    badge = ph.badge_for_price(9.0, prices, 3)
    assert badge["level"] == "good"
    # 15% rule still works with only 3 observations (8.50 is -15%).
    assert ph.badge_for_price(8.50, prices, 3)["level"] == "great"


def test_annotate_scan_result_adds_keys_zip_and_date():
    result = {
        "store": "Cash Saver",
        "storeAddress": "123 Main St, Springfield MO 65802",
        "receiptDate": "11/29/26",
        "items": [
            {"name": "Cherry Coke 6pk", "quantity": 1, "price": 3.48, "upc": "4900007596", "barcode": CHERRY},
            {"name": "Lemons", "quantity": 2, "price": 0.96, "upc": "4053", "plu": "4053", "matchSource": "plu"},
            {"name": "Mystery", "quantity": 1, "price": 2.00},
        ],
    }
    ph.annotate_scan_result(result)
    assert result["storeZip"] == "65802"
    assert result["receiptDate"] == "2026-11-29"
    assert result["items"][0]["productKey"] == CHERRY
    assert result["items"][0]["unitPrice"] == 3.48
    assert result["items"][1]["productKey"] == LEMONS
    assert result["items"][1]["unitPrice"] == 0.48
    assert "productKey" not in result["items"][2]


def test_normalize_receipt_passes_through_zip_date_and_unit_price():
    data = {
        "store": "Cash Saver",
        "storeAddress": "Springfield MO 65802",
        "storeZip": "65802",
        "receiptDate": "11/29/2026",
        "total": 57.34,
        "items": [
            {
                "name": "Lemons",
                "quantity": 2,
                "price": 0.96,
                "unitPrice": 0.48,
                "upc": "4053",
            }
        ],
    }
    result = normalize_receipt("gemini", data)
    assert result["storeZip"] == "65802"
    assert result["receiptDate"] == "11/29/2026"
    assert result["items"][0]["unitPrice"] == 0.48
    assert result["items"][0]["upc"] == "4053"


class _Cursor:
    def __init__(self, existing=None, fail_conflict=False):
        self.existing = existing or {"rows": 0, "receipts": 0}
        self.fail_conflict = fail_conflict
        self.inserts = []
        self._result = None
        self.sql = ""

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        self.sql = sql
        if "COUNT(*)" in sql:
            self._result = self.existing
        elif "INSERT INTO price_observations" in sql:
            key = params[0]
            self.inserts.append(params)
            if self.fail_conflict:
                self._result = None
            else:
                self._result = {"id": len(self.inserts)}
        else:
            self._result = None

    def fetchone(self):
        return self._result

    def fetchall(self):
        return []


class _Conn:
    def __init__(self, cursor):
        self._cursor = cursor

    def cursor(self):
        return self._cursor

    def commit(self):
        return None

    def rollback(self):
        return None


def _db_patch(cursor):
    conn = _Conn(cursor)

    def fake_db():
        # db_connection is a contextmanager; mimic it.
        from contextlib import contextmanager

        @contextmanager
        def cm():
            yield conn

        return cm()

    return fake_db


def test_record_observations_inserts_and_dedupes():
    items = [
        {"name": "Cherry Coke 6pk", "quantity": 1, "price": 3.48, "upc": "4900007596", "barcode": CHERRY},
        {"name": "Lemons", "quantity": 2, "price": 0.96, "upc": "4053", "plu": "4053", "matchSource": "plu"},
        {"name": "Mystery", "quantity": 1, "price": 2.00},
    ]
    payload = {
        "store": "Cash Saver",
        "storeZip": "65802",
        "receiptDate": "2026-11-29",
        "items": items,
    }
    cursor = _Cursor()
    with patch.object(ph, "db_connection", _db_patch(cursor)), patch(
        "backend.services.user_profile.get_user_zip", return_value=None
    ):
        first = ph.record_observations("user-1", payload, now=datetime(2026, 11, 29, 17, 0, tzinfo=timezone.utc))
    assert first["recorded"] == 2
    assert first["skipped"] == 1
    assert first["deduped"] == 0
    assert first["storeZip"] == "65802"
    assert len(cursor.inserts) == 2

    cursor2 = _Cursor(fail_conflict=True)
    with patch.object(ph, "db_connection", _db_patch(cursor2)), patch(
        "backend.services.user_profile.get_user_zip", return_value=None
    ):
        second = ph.record_observations("user-1", payload, now=datetime(2026, 11, 29, 18, 0, tzinfo=timezone.utc))
    assert second["recorded"] == 0
    assert second["deduped"] == 2
    assert second["receiptHash"] == first["receiptHash"]


def test_record_observations_rate_limit():
    cursor = _Cursor(existing={"rows": 200, "receipts": 5})
    payload = {
        "store": "Cash Saver",
        "items": [{"name": "Cherry Coke 6pk", "quantity": 1, "price": 3.48, "barcode": CHERRY}],
    }
    with patch.object(ph, "db_connection", _db_patch(cursor)), patch(
        "backend.services.user_profile.get_user_zip", return_value=None
    ):
        result = ph.record_observations("user-1", payload)
    assert result["rateLimited"] is True
    assert result["recorded"] == 0
    assert cursor.inserts == []


def test_history_for_product_strips_foreign_points():
    now = datetime(2026, 11, 29, tzinfo=timezone.utc)
    rows = [
        _row("me", 3.48, now),
        _row("a", 3.99, now),
        _row("b", 3.79, now),
        _row("c", 4.19, now),
    ]
    with patch.object(ph, "load_recent_pools", return_value={CHERRY: rows}):
        history = ph.history_for_product("me", CHERRY, compare_price=3.48, zip5="65802")
    assert history["productKey"] == CHERRY
    assert history["badge"]["level"] in {"great", "good", "typical"}
    assert all(point["unitPrice"] == 3.48 for point in history["mine"])
    assert "user_id" not in str(history["mine"])
    assert history["weeks"][0]["areaLevel"] == "zip5"


def test_attach_price_signals_skips_badges_when_not_included():
    result = {
        "store": "Cash Saver",
        "storeZip": "65802",
        "items": [
            {"name": "Cherry Coke 6pk", "quantity": 1, "price": 3.48, "barcode": CHERRY},
        ],
    }
    rows = [
        _row("a", 3.99, date(2026, 11, 24)),
        _row("b", 3.79, date(2026, 11, 24)),
        _row("c", 4.19, date(2026, 11, 24)),
    ]
    with patch.object(ph, "load_recent_pools", return_value={CHERRY: rows}) as load:
        ph.attach_price_signals(result, user_id="me", include_badges=False)
    assert result["items"][0]["productKey"] == CHERRY
    assert result["items"][0]["unitPrice"] == 3.48
    assert "priceBadge" not in result["items"][0]
    load.assert_not_called()

    with patch.object(ph, "load_recent_pools", return_value={CHERRY: rows}):
        ph.attach_price_signals(result, user_id="me", include_badges=True)
    assert result["items"][0]["priceBadge"]["level"] in {"great", "good", "typical", "high"}
