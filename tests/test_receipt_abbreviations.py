from backend.services.receipt_abbreviations import expand_receipt_name, infer_brand, infer_category, polish_receipt_item


def test_expands_bc_and_frz():
    assert expand_receipt_name("Bc Italian fancy shred") == "Best Choice Italian Fancy Shredded"
    assert expand_receipt_name("FRZ CUT OKRA") == "Frozen Cut Okra"
    assert infer_brand("Bc Italian fancy shred") == "Best Choice"
    assert infer_category("Bc Italian fancy shred", "other") == "dairy"
    assert infer_category("FRZ CUT OKRA", "other") == "frozen"


def test_polish_fills_brand_and_category():
    item = polish_receipt_item({"name": "Bc Italian fancy shred", "category": "other"})
    assert item["name"] == "Best Choice Italian Fancy Shredded"
    assert item["brand"] == "Best Choice"
    assert item["category"] == "dairy"
