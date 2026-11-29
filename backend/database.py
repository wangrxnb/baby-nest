"""SQLite 连接、建表与设置读写。"""
import json
import sqlite3
from typing import Iterator

import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS anniversaries (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    title          TEXT    NOT NULL,
    calendar_type  TEXT    NOT NULL DEFAULT 'solar',   -- solar | lunar
    date           TEXT    NOT NULL,                   -- 公历日期 YYYY-MM-DD（农历条目存对应/下次公历日期）
    lunar_month    INTEGER,
    lunar_day      INTEGER,
    lunar_year     INTEGER,                            -- 农历年份（可选，用于计算年龄/第几次）
    is_leap_month  INTEGER NOT NULL DEFAULT 0,
    recurring      INTEGER NOT NULL DEFAULT 1,         -- 是否每年循环
    category       TEXT    NOT NULL DEFAULT 'other',
    note           TEXT    NOT NULL DEFAULT '',
    created_at     TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT    NOT NULL,
    event_date TEXT    NOT NULL,
    content    TEXT    NOT NULL DEFAULT '',
    location   TEXT    NOT NULL DEFAULT '',
    province   TEXT    NOT NULL DEFAULT '',        -- 关联的省份（旅行地图用）
    created_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS photos (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id   INTEGER REFERENCES events(id) ON DELETE CASCADE,
    filename   TEXT    NOT NULL,
    caption    TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS periods (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    start_date TEXT    NOT NULL,                   -- 开始日期 YYYY-MM-DD
    end_date   TEXT,                               -- 结束日期；NULL 表示还在经期
    symptoms   TEXT    NOT NULL DEFAULT '',        -- 身体感受，逗号分隔的 key
    note       TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS intimacy (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    date       TEXT    NOT NULL,                   -- 日期 YYYY-MM-DD，一天一条
    events     TEXT    NOT NULL DEFAULT '[]',      -- JSON：[{time, protection}, ...]
    note       TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_photos_event ON photos(event_id);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
CREATE INDEX IF NOT EXISTS idx_periods_start ON periods(start_date);
CREATE INDEX IF NOT EXISTS idx_intimacy_date ON intimacy(date);
"""

DEFAULT_SETTINGS = {
    "together_since": "",
    "partner_a_name": "我",
    "partner_b_name": "宝宝",
}


def connect() -> sqlite3.Connection:
    # FastAPI 的同步依赖运行在线程池里，连接可能被不同线程使用；
    # 每个请求独享一个连接，因此关闭同线程检查是安全的。
    conn = sqlite3.connect(config.DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _migrate_intimacy_events(conn: sqlite3.Connection) -> None:
    """把旧版「一行一个时间点」的数据合并成「一天一条 events JSON」。"""
    rows = conn.execute(
        "SELECT id, date, time, protection, note, created_at FROM intimacy "
        "ORDER BY date ASC, time ASC, id ASC"
    ).fetchall()
    if not rows:
        return

    merged: dict[str, dict] = {}
    for row in rows:
        entry = merged.setdefault(
            row["date"],
            {"events": [], "note": "", "created_at": row["created_at"]},
        )
        if row["time"]:
            protection = {"yes": "other", "no": "none"}.get(
                row["protection"], "none"
            )
            entry["events"].append(
                {"time": row["time"], "protection": protection}
            )
        if row["note"]:
            entry["note"] = f"{entry['note']} {row['note']}".strip()

    conn.execute("DELETE FROM intimacy")
    for record_date, entry in merged.items():
        conn.execute(
            "INSERT INTO intimacy (date, events, note, created_at) VALUES (?, ?, ?, ?)",
            (
                record_date,
                json.dumps(
                    entry["events"], ensure_ascii=False, separators=(",", ":")
                ),
                entry["note"],
                entry["created_at"],
            ),
        )


def init_db() -> None:
    conn = connect()
    try:
        conn.executescript(SCHEMA)

        # 兼容旧数据库：早期版本没有 province 字段，启动时自动补上
        event_columns = {
            row["name"] for row in conn.execute("PRAGMA table_info(events)").fetchall()
        }
        if "province" not in event_columns:
            conn.execute(
                "ALTER TABLE events ADD COLUMN province TEXT NOT NULL DEFAULT ''"
            )

        # 兼容旧数据库：农历纪念日新增可选的农历年份，用来计算年龄
        anniversary_columns = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(anniversaries)").fetchall()
        }
        if "lunar_year" not in anniversary_columns:
            conn.execute("ALTER TABLE anniversaries ADD COLUMN lunar_year INTEGER")

        # 兼容旧数据库：爱爱记录升级为一天一条、events 存多个时间点
        intimacy_columns = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(intimacy)").fetchall()
        }
        if "events" not in intimacy_columns:
            conn.execute(
                "ALTER TABLE intimacy ADD COLUMN events TEXT NOT NULL DEFAULT '[]'"
            )
            if {"time", "protection"} <= intimacy_columns:
                _migrate_intimacy_events(conn)

        for key, value in DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)",
                (key, value),
            )
        conn.commit()
    finally:
        conn.close()


def get_db() -> Iterator[sqlite3.Connection]:
    """FastAPI 依赖：每个请求一个连接，成功提交、失败回滚。"""
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def load_settings(conn: sqlite3.Connection) -> dict:
    settings = dict(DEFAULT_SETTINGS)
    for row in conn.execute("SELECT key, value FROM settings").fetchall():
        settings[row["key"]] = row["value"]
    return settings


def save_setting(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute(
        "INSERT INTO settings(key, value) VALUES (?, ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, value),
    )
