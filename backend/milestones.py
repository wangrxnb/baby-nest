"""根据「在一起的第一天」自动计算纪念里程碑。

里程碑不写入数据库，每次按设置实时计算：
- 每 100 天：在一起 100 天、200 天……（包含 1000 天）
- 特殊天数：520、999、1314、2013
- 每周年：在一起 1 周年、2 周年……

只返回今天及以后的里程碑，按日期排序。
"""
from datetime import date, timedelta

DAY_STEP = 100
DAY_MILESTONE_COUNT = 6
YEAR_MILESTONE_COUNT = 3

SPECIAL_DAYS = {
    520: ("💖", "我爱你"),
    999: ("💞", "长长久久"),
    1314: ("💍", "一生一世"),
    2013: ("💌", "爱你一生"),
}


def _safe_replace_year(value: date, year: int) -> date:
    """2 月 29 日在平年按 2 月 28 日计算。"""
    try:
        return value.replace(year=year)
    except ValueError:
        return date(year, 2, 28)


def _day_emoji(days: int) -> str:
    if days % 1000 == 0:
        return "🎊"
    if days % 500 == 0:
        return "🎉"
    if days == 100:
        return "💯"
    return "💞"


def _normalize_start(together_since: str) -> date | None:
    try:
        return date.fromisoformat(together_since)
    except (TypeError, ValueError):
        return None


def build_milestones(
    together_since: str, today: date, limit: int = 12
) -> list[dict]:
    """生成今天及以后的里程碑列表；没有有效的开始日期时返回空列表。"""
    start = _normalize_start(together_since)
    if start is None:
        return []

    elapsed = (today - start).days
    items: list[dict] = []

    # 每 100 天一个里程碑（含今天如果恰好是整数天）
    first_days = max(
        DAY_STEP,
        ((max(elapsed, 1) + DAY_STEP - 1) // DAY_STEP) * DAY_STEP,
    )
    for index in range(DAY_MILESTONE_COUNT):
        days = first_days + index * DAY_STEP
        milestone_date = start + timedelta(days=days)
        if milestone_date < today:
            continue
        items.append(
            {
                "key": f"day-{days}",
                "kind": "day",
                "value": days,
                "title": f"在一起 {days} 天",
                "date": milestone_date.isoformat(),
                "days_left": (milestone_date - today).days,
                "emoji": _day_emoji(days),
                "note": "",
                "milestone": True,
            }
        )

    # 特殊数字：520 / 999 / 1314 / 2013
    for days, (emoji, note) in SPECIAL_DAYS.items():
        milestone_date = start + timedelta(days=days)
        if milestone_date < today:
            continue
        items.append(
            {
                "key": f"special-{days}",
                "kind": "special",
                "value": days,
                "title": f"在一起 {days} 天",
                "date": milestone_date.isoformat(),
                "days_left": (milestone_date - today).days,
                "emoji": emoji,
                "note": note,
                "milestone": True,
            }
        )

    # 周年
    years_found = 0
    for years in range(1, 101):
        milestone_date = _safe_replace_year(start, start.year + years)
        if milestone_date < today:
            continue
        items.append(
            {
                "key": f"year-{years}",
                "kind": "year",
                "value": years,
                "title": f"在一起 {years} 周年",
                "date": milestone_date.isoformat(),
                "days_left": (milestone_date - today).days,
                "emoji": "🎉",
                "note": "",
                "milestone": True,
            }
        )
        years_found += 1
        if years_found >= YEAR_MILESTONE_COUNT:
            break

    items.sort(key=lambda item: item["date"])
    return items[:limit]
