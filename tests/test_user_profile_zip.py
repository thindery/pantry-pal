import pytest

from backend.services import user_profile


def test_set_user_zip_rejects_invalid_without_writing():
    with pytest.raises(ValueError, match="INVALID_ZIP"):
        user_profile.set_user_zip("user-1", "12")
    with pytest.raises(ValueError, match="INVALID_ZIP"):
        user_profile.set_user_zip("user-1", "abcde")


def test_set_user_zip_rejects_missing_user():
    with pytest.raises(ValueError, match="INVALID_USER"):
        user_profile.set_user_zip("", "65802")
