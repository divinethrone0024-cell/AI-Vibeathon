from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Role = Literal["super_admin", "organization_admin", "operator", "analyst", "viewer"]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=256)
    role: Role
    # Required for organization roles, must be empty for super_admin (same rule as the portal UI).
    organization_id: str | None = Field(default=None, max_length=64)

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        value = value.strip().lower()
        if "@" not in value:
            raise ValueError("Enter a valid email address")
        return value

    @field_validator("organization_id")
    @classmethod
    def _org(cls, value: str | None) -> str | None:
        value = (value or "").strip().upper()
        return value or None


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: Role
    organization: str | None = None
    organization_id: str | None = None
    permissions: list[str]


class LoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int  # seconds
    user: UserOut


class MediaToken(BaseModel):
    token: str
    expires_in: int
