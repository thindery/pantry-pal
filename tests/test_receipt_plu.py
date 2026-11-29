"""Local IFPS produce PLU map (not looked up in UPC databases)."""

from backend.services.plu_service import lookup_plu, normalize_plu, plu_map


def test_plu_map_covers_common_us_codes():
    assert len(plu_map()) >= 150
    assert plu_map()["4053"]["name"] == "Lemons"
    assert plu_map()["4053"]["category"] == "produce"


def test_4053_is_lemons():
    hit = lookup_plu("4053")
    assert hit is not None
    assert hit["name"] == "Lemons"
    assert hit["category"] == "produce"
    assert hit["plu"] == "4053"
    assert hit["organic"] is False
    assert not hit.get("imageUrl")  # no invented product photo


def test_organic_nine_prefix_adds_organic_to_base_name():
    # (f) 94053 → Organic Lemons
    assert normalize_plu("94053") == ("4053", True)
    hit = lookup_plu("94053")
    assert hit is not None
    assert hit["name"] == "Organic Lemons"
    assert hit["category"] == "produce"
    assert hit["organic"] is True


def test_legacy_eight_prefix_strips_to_base_without_organic():
    assert normalize_plu("84053") == ("4053", False)
    hit = lookup_plu("84053")
    assert hit is not None
    assert hit["name"] == "Lemons"
    assert hit["organic"] is False


def test_unknown_or_non_plu_returns_none():
    assert lookup_plu("0000") is None
    assert lookup_plu("12") is None
    assert lookup_plu("4900007596") is None
    assert lookup_plu("") is None
    assert lookup_plu(None) is None
