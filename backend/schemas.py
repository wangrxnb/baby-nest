"""请求体模型。"""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class LoginPayload(BaseModel):
    password: str = Field(min_length=1, max_length=100)


class AnniversaryIn(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    calendar_type: Literal["solar", "lunar"] = "solar"
    date: str = ""
    lunar_month: Optional[int] = Field(default=None, ge=1, le=12)
    lunar_day: Optional[int] = Field(default=None, ge=1, le=30)
    lunar_year: Optional[int] = Field(default=None, ge=1900, le=2099)
    is_leap_month: bool = False
    recurring: bool = True
    category: str = Field(default="other", max_length=20)
    note: str = Field(default="", max_length=500)


class EventIn(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    event_date: str = ""
    content: str = Field(default="", max_length=5000)
    location: str = Field(default="", max_length=100)
    province: str = Field(default="", max_length=20)


class SettingsIn(BaseModel):
    together_since: str = ""
    partner_a_name: str = Field(default="我", max_length=20)
    partner_b_name: str = Field(default="宝宝", max_length=20)


class PeriodIn(BaseModel):
    start_date: str = ""
    end_date: Optional[str] = None
    symptoms: list[str] = Field(default_factory=list)
    note: str = Field(default="", max_length=500)


class IntimacyEventIn(BaseModel):
    time: str = ""
    protection: str = ""


class IntimacyIn(BaseModel):
    date: str = ""
    events: list[IntimacyEventIn] = Field(default_factory=list)
    note: str = Field(default="", max_length=500)
