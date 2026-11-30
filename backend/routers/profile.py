"""PP-262: signed-in user profile (account ZIP)."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from backend.auth_session import require_authenticated_user_id
from backend.models.responses import error_response, success_response
from backend.services import user_profile

router = APIRouter(prefix="/api/profile", tags=["Profile"])


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    zip: Optional[str] = Field(default=None, max_length=10)


def _payload(user_id: str) -> dict[str, str | None]:
    return {"zip": user_profile.get_user_zip(user_id)}


@router.get("")
async def get_profile(user_id: str = Depends(require_authenticated_user_id)):
    return success_response(_payload(user_id))


@router.put("")
async def update_profile(
    body: ProfileUpdateRequest,
    user_id: str = Depends(require_authenticated_user_id),
):
    try:
        zip_code = user_profile.set_user_zip(user_id, body.zip)
    except ValueError as exc:
        if str(exc) == "INVALID_ZIP":
            raise HTTPException(
                status_code=400,
                detail=error_response("INVALID_ZIP", "Enter a 5-digit US ZIP code, or leave it blank."),
            ) from exc
        raise
    return success_response({"zip": zip_code})
