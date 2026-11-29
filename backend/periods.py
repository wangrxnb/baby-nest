"""小日子（姨妈记录）：周期统计与预测。

不做医疗用途，只是根据历史记录估算，帮助记住日子。
"""
from datetime import date, timedelta

DEFAULT_CYCLE_DAYS = 28
DEFAULT_PERIOD_DAYS = 5
MIN_CYCLE_DAYS = 15
MAX_CYCLE_DAYS = 60
MIN_PERIOD_DAYS = 1
MAX_PERIOD_DAYS = 15

SYMPTOM_OPTIONS = [
    {"key": "cramp", "label": "痛经"},
    {"key": "backache", "label": "腰酸"},
    {"key": "fatigue", "label": "疲惫"},
    {"key": "moody", "label": "心情烦躁"},
    {"key": "happy", "label": "心情不错"},
    {"key": "headache", "label": "头痛"},
    {"key": "sore", "label": "乳房胀痛"},
    {"key": "none", "label": "没什么不适"},
]
SYMPTOM_KEYS = {item["key"] for item in SYMPTOM_OPTIONS}


def parse_iso(value: str | None) -> date | None:
    try:
        return date.fromisoformat(value) if value else None
    except (TypeError, ValueError):
        return None


def serialize_record(row) -> dict:
    return {
        "id": row["id"],
        "start_date": row["start_date"],
        "end_date": row["end_date"],
        "symptoms": [key for key in (row["symptoms"] or "").split(",") if key],
        "note": row["note"],
        "created_at": row["created_at"],
    }


def analyze(records: list[dict], today: date) -> dict:
    """根据记录计算平均周期、平均经期和下一次预测。"""
    if not records:
        return {
            "record_count": 0,
            "avg_cycle": DEFAULT_CYCLE_DAYS,
            "avg_period": DEFAULT_PERIOD_DAYS,
            "cycle_from_records": False,
            "period_from_records": False,
            "last_start": None,
            "last_end": None,
            "ongoing": False,
            "cycle_day": None,
            "next_start": None,
            "days_until": None,
            "predictions": [],
        }

    starts = sorted(
        start for start in (parse_iso(record["start_date"]) for record in records) if start
    )

    gaps = [(later - earlier).days for earlier, later in zip(starts, starts[1:])]
    valid_gaps = [gap for gap in gaps if MIN_CYCLE_DAYS <= gap <= MAX_CYCLE_DAYS]
    avg_cycle = (
        round(sum(valid_gaps) / len(valid_gaps)) if valid_gaps else DEFAULT_CYCLE_DAYS
    )

    durations = []
    for record in records:
        start = parse_iso(record["start_date"])
        end = parse_iso(record["end_date"])
        if start and end:
            days = (end - start).days + 1
            if MIN_PERIOD_DAYS <= days <= MAX_PERIOD_DAYS:
                durations.append(days)
    avg_period = (
        round(sum(durations) / len(durations)) if durations else DEFAULT_PERIOD_DAYS
    )

    last = max(records, key=lambda record: (record["start_date"], record["id"]))
    last_start = parse_iso(last["start_date"])
    last_end = parse_iso(last["end_date"])
    ongoing = last_end is None
    cycle_day = (today - last_start).days + 1 if last_start else None

    next_start = last_start + timedelta(days=avg_cycle) if last_start else None
    predictions = (
        [
            (last_start + timedelta(days=avg_cycle * step)).isoformat()
            for step in range(1, 7)
        ]
        if last_start
        else []
    )

    return {
        "record_count": len(records),
        "avg_cycle": avg_cycle,
        "avg_period": avg_period,
        "cycle_from_records": bool(valid_gaps),
        "period_from_records": bool(durations),
        "last_start": last_start.isoformat() if last_start else None,
        "last_end": last_end.isoformat() if last_end else None,
        "ongoing": ongoing,
        "cycle_day": cycle_day,
        "next_start": next_start.isoformat() if next_start else None,
        "days_until": (next_start - today).days if next_start else None,
        "predictions": predictions,
    }


def find_overlap(
    conn, start: date, end: date, today: date, exclude_id: int | None = None
) -> bool:
    """检查新记录是否和已有记录重叠（进行中的记录按“到今天为止”计算）。"""
    for row in conn.execute("SELECT id, start_date, end_date FROM periods").fetchall():
        if exclude_id is not None and row["id"] == exclude_id:
            continue
        other_start = parse_iso(row["start_date"])
        if other_start is None:
            continue
        other_end = parse_iso(row["end_date"]) or today
        if start <= other_end and end >= other_start:
            return True
    return False
