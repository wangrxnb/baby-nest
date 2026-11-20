"""农历相关工具：日期换算、农历文案、下一次出现的公历日期。"""
from datetime import date, timedelta
from functools import lru_cache

from lunardate import LunarDate

MONTH_NAMES = ["", "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"]
_DIGITS = "一二三四五六七八九十"
_MAX_SCAN_DAYS = 4000  # 留足余量，兼容少见的闰月组合


def lunar_day_label(day: int) -> str:
    """1 -> 初一，15 -> 十五，23 -> 廿三，30 -> 三十。"""
    if day <= 10:
        return "初十" if day == 10 else "初" + _DIGITS[day - 1]
    if day < 20:
        return "十" + _DIGITS[day - 11]
    if day == 20:
        return "二十"
    if day < 30:
        return "廿" + _DIGITS[day - 21]
    return "三十"


def lunar_label(month: int, day: int, is_leap_month: bool = False) -> str:
    leap = "闰" if is_leap_month else ""
    return f"农历{leap}{MONTH_NAMES[month]}月{lunar_day_label(day)}"


@lru_cache(maxsize=8192)
def _solar_to_lunar(year: int, month: int, day: int) -> LunarDate:
    return LunarDate.from_solar_date(year, month, day)


def solar_to_lunar(value: date) -> LunarDate:
    return _solar_to_lunar(value.year, value.month, value.day)


def lunar_to_solar(year: int, month: int, day: int, is_leap_month: bool = False) -> date:
    return LunarDate(year, month, day, is_leap_month).to_solar_date()


def next_lunar_occurrence(
    month: int, day: int, is_leap_month: bool, start: date
) -> date | None:
    """从 start（含）开始，找到下一个农历 month/day 对应的公历日期。

    采用逐日扫描的方式，闰月、大小月都由 lunardate 精确处理；
    最多向后找 400 天（覆盖闰月导致的间隔）。
    """
    for offset in range(_MAX_SCAN_DAYS):
        current = start + timedelta(days=offset)
        lunar = solar_to_lunar(current)
        if (
            lunar.month == month
            and lunar.day == day
            and bool(lunar.is_leap_month) == bool(is_leap_month)
        ):
            return current
    return None
