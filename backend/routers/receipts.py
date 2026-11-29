"""Receipt scanning routes."""

from __future__ import annotations

import logging
import re
import time

from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool

from backend.auth_session import require_authenticated_user_id
from backend.models.responses import error_response, success_response
from backend.models.schemas import ReceiptScanRequest
from backend.services import ai_providers, price_history, receipt_enrichment, receipt_ocr, subscription_service

router = APIRouter(prefix="/api/receipts", tags=["Receipts"])
logger = logging.getLogger("pantry.receipts")


@router.post("/scan")
async def scan_receipt(body: ReceiptScanRequest, user_id: str = Depends(require_authenticated_user_id)):
    if not re.match(r"^[A-Za-z0-9+/]*={0,2}$", body.image):
        raise HTTPException(
            status_code=400,
            detail=error_response("VALIDATION_ERROR", "Invalid base64 image data"),
        )

    check = subscription_service.can_scan_receipt(user_id)
    if not check["allowed"]:
        raise HTTPException(
            status_code=403,
            detail=error_response("FORBIDDEN", "Receipt scan limit reached for this month"),
        )

    start = time.time()
    try:
        # PP-186: AI first (selected provider, then fallback) when the flag is on;
        # pytesseract is the final fallback and the only path when the flag is off.
        # Threadpool: provider calls are blocking HTTP with a timeout.
        result = await run_in_threadpool(ai_providers.scan_receipt_with_ai, body.image)
        engine = "ai"
        ai_count = 0 if result is None else len(result["items"])
        if result is None or not result["items"]:
            logger.warning(
                "receipt_scan ai_items=%s fallback=pytesseract",
                "none" if result is None else "0",
            )
            result = receipt_ocr.scan_receipt_image(body.image)
            engine = "pytesseract"
        if not result["items"]:
            logger.warning(
                "receipt_scan engine=%s items=0 reason=no_items_extracted",
                engine,
            )
        else:
            try:
                result["items"] = await receipt_enrichment.enrich_receipt_items(result["items"], store=result.get("store"))
            except Exception:
                logger.exception("receipt_enrichment failed; returning unenriched items")
            matched = sum(1 for item in result["items"] if item.get("matchSource"))
            logger.info(
                "receipt_scan engine=%s items=%d ai_items=%s matched=%d",
                engine,
                len(result["items"]),
                ai_count,
                matched,
            )
        try:
            price_history.attach_price_signals(
                result,
                user_id=user_id,
                include_badges=subscription_service.is_paid_user(user_id),
            )
        except Exception:
            logger.exception("price_history annotate failed; returning items without signals")
            try:
                price_history.annotate_scan_result(result)
            except Exception:
                logger.exception("price_history annotate_scan_result failed")
        subscription_service.increment_usage(user_id, "receiptScans")
        duration_ms = int((time.time() - start) * 1000)
        return success_response(
            {
                "items": result["items"],
                "store": result.get("store"),
                "storeZip": result.get("storeZip"),
                "receiptDate": result.get("receiptDate"),
                "total": result.get("total"),
                "confidence": result["confidence"],
            },
            {
                "ocrEngine": engine,
                "processingTimeMs": duration_ms,
                "rawLength": len(result.get("rawText", "")),
            },
        )
    except Exception:
        raise HTTPException(
            status_code=500,
            detail=error_response("OCR_ERROR", "Receipt scan failed"),
        )