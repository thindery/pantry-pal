"""PP-261: price history and 'good price' signals."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, Query

from backend.auth_session import require_authenticated_user_id
from backend.models.responses import success_response
from backend.models.schemas import PriceHistoryRecordRequest, PriceHistorySignalsRequest
from backend.services import price_history, subscription_service

router = APIRouter(prefix="/api/price-history", tags=["Price history"])
logger = logging.getLogger("pantry.price_history")


@router.post("/observations")
async def record_observations(
    body: PriceHistoryRecordRequest,
    user_id: str = Depends(require_authenticated_user_id),
):
    result = price_history.record_observations(user_id, body.model_dump())
    logger.info(
        "price_obs recorded=%s deduped=%s skipped=%s rate_limited=%s",
        result.get("recorded"),
        result.get("deduped"),
        result.get("skipped"),
        bool(result.get("rateLimited")),
    )
    return success_response(result)


@router.post("/signals")
async def price_signals(
    body: PriceHistorySignalsRequest,
    user_id: str = Depends(require_authenticated_user_id),
):
    if not subscription_service.is_paid_user(user_id):
        return success_response({"locked": True, "signals": []})
    zip5 = body.storeZip or body.fallbackZip
    signals = price_history.signals_for_items(
        user_id,
        [item.model_dump() for item in body.items],
        zip5=zip5,
    )
    return success_response({"locked": False, "signals": signals})


@router.get("")
async def get_price_history(
    productKey: str = Query(..., min_length=1, max_length=32),
    comparePrice: float | None = Query(default=None, gt=0, lt=100000),
    zip: str | None = Query(default=None, max_length=10),
    user_id: str = Depends(require_authenticated_user_id),
):
    if not subscription_service.is_paid_user(user_id):
        key = price_history.product_key_for_item({"barcode": productKey, "upc": productKey, "productKey": productKey})
        return success_response(
            {
                "locked": True,
                "productKey": key,
                "badge": None,
                "mine": [],
                "weeks": [],
            }
        )
    payload = price_history.history_for_product(
        user_id,
        productKey,
        compare_price=comparePrice,
        zip5=zip,
    )
    payload["locked"] = False
    return success_response(payload)
