"""爱爱记录：一天一条记录，可包含多个时间点，每个时间点单独选择措施。"""
import json

PROTECTION_OPTIONS = [
    {"key": "none", "label": "无措施"},
    {"key": "condom", "label": "避孕套"},
    {"key": "withdrawal", "label": "体外排精"},
    {"key": "no_ejaculation", "label": "未射精"},
    {"key": "emergency", "label": "紧急避孕"},
    {"key": "short_term", "label": "短效避孕"},
    {"key": "long_term", "label": "长效避孕"},
    {"key": "other", "label": "其他措施"},
]
PROTECTION_KEYS = {option["key"] for option in PROTECTION_OPTIONS}


def serialize_events(raw: str | None) -> list[dict]:
    try:
        events = json.loads(raw or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(events, list):
        return []

    result = []
    for event in events:
        if not isinstance(event, dict):
            continue
        time_value = str(event.get("time") or "")
        protection = str(event.get("protection") or "")
        if time_value:
            result.append({"time": time_value, "protection": protection})
    return result


def dumps_events(events: list[dict]) -> str:
    return json.dumps(events, ensure_ascii=False, separators=(",", ":"))


def serialize_record(row) -> dict:
    return {
        "id": row["id"],
        "date": row["date"],
        "events": serialize_events(row["events"]),
        "note": row["note"],
        "created_at": row["created_at"],
    }
