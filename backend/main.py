"""宝宝小窝 - FastAPI 应用入口。

启动方式（在项目根目录）：
    uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000
"""
import sqlite3
from contextlib import asynccontextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Optional
from uuid import uuid4

from fastapi import (
    APIRouter,
    Cookie,
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    Response,
    UploadFile,
)
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

import auth
import config
import database
from lunar_utils import lunar_label, next_lunar_occurrence
from schemas import AnniversaryIn, EventIn, LoginPayload, SettingsIn


@asynccontextmanager
async def lifespan(_: FastAPI):
    database.init_db()
    yield


app = FastAPI(title="宝宝小窝", lifespan=lifespan)

# 除登录相关接口外，其余接口都需要登录
api = APIRouter(prefix="/api", dependencies=[Depends(auth.require_auth)])


# ---------------------------------------------------------------------------
# 工具函数
# ---------------------------------------------------------------------------

def _now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def parse_iso_date(value: str, field_name: str = "日期") -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"{field_name}格式不对，应为 YYYY-MM-DD")


def safe_replace_year(value: date, year: int) -> date:
    """2 月 29 日在平年按 2 月 28 日计算。"""
    try:
        return value.replace(year=year)
    except ValueError:
        return date(year, 2, 28)


def serialize_anniversary(row: sqlite3.Row, today: date) -> dict:
    item = {
        "id": row["id"],
        "title": row["title"],
        "calendar_type": row["calendar_type"],
        "date": row["date"],
        "lunar_month": row["lunar_month"],
        "lunar_day": row["lunar_day"],
        "is_leap_month": bool(row["is_leap_month"]),
        "recurring": bool(row["recurring"]),
        "category": row["category"],
        "note": row["note"],
        "next_date": None,
        "days_left": None,
        "occurrence": None,
        "lunar_label": None,
    }

    if row["calendar_type"] == "lunar" and row["lunar_month"] and row["lunar_day"]:
        item["lunar_label"] = lunar_label(
            row["lunar_month"], row["lunar_day"], item["is_leap_month"]
        )
        next_date = next_lunar_occurrence(
            row["lunar_month"], row["lunar_day"], item["is_leap_month"], today
        )
        if next_date:
            item["next_date"] = next_date.isoformat()
            item["days_left"] = (next_date - today).days
        return item

    try:
        original = date.fromisoformat(row["date"])
    except (TypeError, ValueError):
        return item

    if item["recurring"]:
        candidate = safe_replace_year(original, today.year)
        if candidate < today:
            candidate = safe_replace_year(original, today.year + 1)
        item["next_date"] = candidate.isoformat()
        item["days_left"] = (candidate - today).days
        item["occurrence"] = candidate.year - original.year
    else:
        item["next_date"] = original.isoformat()
        item["days_left"] = (original - today).days
    return item


def anniversary_sort_key(item: dict) -> tuple:
    days_left = item["days_left"]
    if days_left is None:
        return (2, 0)
    if days_left >= 0:
        return (0, days_left)  # 即将到来的按由近到远
    return (1, -days_left)     # 已过去的按由近到远


def fetch_anniversary(conn: sqlite3.Connection, ann_id: int) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM anniversaries WHERE id = ?", (ann_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="纪念日不存在")
    return row


def validate_anniversary(payload: AnniversaryIn) -> dict:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="请填写纪念日名称")

    if payload.calendar_type == "lunar":
        if not payload.lunar_month or not payload.lunar_day:
            raise HTTPException(status_code=400, detail="农历纪念日需要选择月份和日期")
        next_date = next_lunar_occurrence(
            payload.lunar_month, payload.lunar_day, payload.is_leap_month, date.today()
        )
        if next_date is None:
            raise HTTPException(
                status_code=400,
                detail="这个农历日期不存在哦，检查一下月份、日期和闰月",
            )
        return {
            "title": title,
            "calendar_type": "lunar",
            "date": next_date.isoformat(),
            "lunar_month": payload.lunar_month,
            "lunar_day": payload.lunar_day,
            "is_leap_month": 1 if payload.is_leap_month else 0,
            "recurring": 1,
            "category": payload.category or "other",
            "note": payload.note.strip(),
        }

    if not payload.date:
        raise HTTPException(status_code=400, detail="请选择日期")
    original = parse_iso_date(payload.date)
    return {
        "title": title,
        "calendar_type": "solar",
        "date": original.isoformat(),
        "lunar_month": None,
        "lunar_day": None,
        "is_leap_month": 0,
        "recurring": 1 if payload.recurring else 0,
        "category": payload.category or "other",
        "note": payload.note.strip(),
    }


def validate_event(payload: EventIn) -> dict:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="给这段故事起个名字吧")
    if not payload.event_date:
        raise HTTPException(status_code=400, detail="请选择日期")
    event_date = parse_iso_date(payload.event_date, "故事日期")
    return {
        "title": title,
        "event_date": event_date.isoformat(),
        "content": payload.content.strip(),
        "location": payload.location.strip(),
        "province": payload.province.strip()[:20],
    }


def photo_to_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "event_id": row["event_id"],
        "url": f"/api/photos/file/{row['filename']}",
        "caption": row["caption"],
        "created_at": row["created_at"],
    }


def events_with_photos(conn: sqlite3.Connection, rows: list[sqlite3.Row]) -> list[dict]:
    if not rows:
        return []
    ids = [row["id"] for row in rows]
    placeholders = ",".join("?" * len(ids))
    photo_rows = conn.execute(
        f"SELECT * FROM photos WHERE event_id IN ({placeholders}) ORDER BY id ASC", ids
    ).fetchall()
    grouped: dict[int, list[dict]] = {}
    for photo in photo_rows:
        grouped.setdefault(photo["event_id"], []).append(photo_to_dict(photo))

    result = []
    for row in rows:
        item = dict(row)
        item["photos"] = grouped.get(row["id"], [])
        result.append(item)
    return result


def delete_photo_files(filenames: list[str]) -> None:
    for filename in filenames:
        try:
            (config.UPLOAD_DIR / filename).unlink(missing_ok=True)
        except OSError:
            pass


# ---------------------------------------------------------------------------
# 登录 / 登出
# ---------------------------------------------------------------------------

@app.post("/api/auth/login")
def login(payload: LoginPayload, request: Request, response: Response):
    ip = request.client.host if request.client else "unknown"
    auth.ensure_not_limited(ip)

    if not auth.verify_password(payload.password):
        auth.record_failure(ip)
        raise HTTPException(status_code=401, detail="暗号不对哦，再想想～")

    auth.clear_failures(ip)
    response.set_cookie(
        key=config.COOKIE_NAME,
        value=auth.create_session_token(),
        max_age=config.SESSION_DAYS * 24 * 3600,
        httponly=True,
        samesite="lax",
        secure=config.COOKIE_SECURE,
        path="/",
    )
    return {"ok": True}


@app.post("/api/auth/logout")
def logout(response: Response):
    response.delete_cookie(config.COOKIE_NAME, path="/")
    return {"ok": True}


@app.get("/api/auth/status")
def auth_status(baby_nest_session: Optional[str] = Cookie(default=None)):
    return {"authenticated": auth.verify_session_token(baby_nest_session)}


# ---------------------------------------------------------------------------
# 设置
# ---------------------------------------------------------------------------

@api.get("/settings")
def get_settings(conn: sqlite3.Connection = Depends(database.get_db)):
    return database.load_settings(conn)


@api.put("/settings")
def update_settings(
    payload: SettingsIn, conn: sqlite3.Connection = Depends(database.get_db)
):
    together_since = payload.together_since.strip()
    if together_since:
        parse_iso_date(together_since, "在一起的开始日期")

    database.save_setting(conn, "together_since", together_since)
    database.save_setting(conn, "partner_a_name", payload.partner_a_name.strip() or "我")
    database.save_setting(conn, "partner_b_name", payload.partner_b_name.strip() or "宝宝")
    return database.load_settings(conn)


# ---------------------------------------------------------------------------
# 纪念日
# ---------------------------------------------------------------------------

@api.get("/anniversaries")
def list_anniversaries(conn: sqlite3.Connection = Depends(database.get_db)):
    today = date.today()
    rows = conn.execute("SELECT * FROM anniversaries").fetchall()
    items = [serialize_anniversary(row, today) for row in rows]
    items.sort(key=anniversary_sort_key)
    return items


@api.post("/anniversaries", status_code=201)
def create_anniversary(
    payload: AnniversaryIn, conn: sqlite3.Connection = Depends(database.get_db)
):
    data = validate_anniversary(payload)
    cursor = conn.execute(
        """INSERT INTO anniversaries
           (title, calendar_type, date, lunar_month, lunar_day, is_leap_month,
            recurring, category, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            data["title"],
            data["calendar_type"],
            data["date"],
            data["lunar_month"],
            data["lunar_day"],
            data["is_leap_month"],
            data["recurring"],
            data["category"],
            data["note"],
            _now_iso(),
        ),
    )
    row = fetch_anniversary(conn, cursor.lastrowid)
    return serialize_anniversary(row, date.today())


@api.put("/anniversaries/{ann_id}")
def update_anniversary(
    ann_id: int,
    payload: AnniversaryIn,
    conn: sqlite3.Connection = Depends(database.get_db),
):
    fetch_anniversary(conn, ann_id)
    data = validate_anniversary(payload)
    conn.execute(
        """UPDATE anniversaries SET
           title = ?, calendar_type = ?, date = ?, lunar_month = ?, lunar_day = ?,
           is_leap_month = ?, recurring = ?, category = ?, note = ?
           WHERE id = ?""",
        (
            data["title"],
            data["calendar_type"],
            data["date"],
            data["lunar_month"],
            data["lunar_day"],
            data["is_leap_month"],
            data["recurring"],
            data["category"],
            data["note"],
            ann_id,
        ),
    )
    row = fetch_anniversary(conn, ann_id)
    return serialize_anniversary(row, date.today())


@api.delete("/anniversaries/{ann_id}", status_code=204)
def delete_anniversary(ann_id: int, conn: sqlite3.Connection = Depends(database.get_db)):
    fetch_anniversary(conn, ann_id)
    conn.execute("DELETE FROM anniversaries WHERE id = ?", (ann_id,))


# ---------------------------------------------------------------------------
# 时光轴事件
# ---------------------------------------------------------------------------

@api.get("/events")
def list_events(
    province: Optional[str] = None,
    conn: sqlite3.Connection = Depends(database.get_db),
):
    if province:
        rows = conn.execute(
            "SELECT * FROM events WHERE province = ? ORDER BY event_date DESC, id DESC",
            (province,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM events ORDER BY event_date DESC, id DESC"
        ).fetchall()
    return events_with_photos(conn, rows)


@api.get("/travel-map")
def travel_map(conn: sqlite3.Connection = Depends(database.get_db)):
    rows = conn.execute(
        "SELECT province, COUNT(*) AS count, MAX(event_date) AS last_date "
        "FROM events WHERE province != '' GROUP BY province"
    ).fetchall()

    # 每个省份取最近一段故事的第一张照片作为封面
    cover_rows = conn.execute(
        """SELECT e.province AS province, p.filename AS filename
           FROM events e
           JOIN photos p ON p.event_id = e.id
           WHERE e.province != ''
           ORDER BY e.event_date DESC, e.id DESC, p.id ASC"""
    ).fetchall()
    covers: dict[str, str] = {}
    for row in cover_rows:
        covers.setdefault(row["province"], f"/api/photos/file/{row['filename']}")

    provinces = [
        {
            "province": row["province"],
            "count": row["count"],
            "last_date": row["last_date"],
            "cover": covers.get(row["province"]),
        }
        for row in rows
    ]
    provinces.sort(key=lambda item: (-item["count"], item["province"]))
    return {
        "provinces": provinces,
        "province_count": len(provinces),
        "story_count": sum(item["count"] for item in provinces),
    }


@api.post("/events", status_code=201)
def create_event(payload: EventIn, conn: sqlite3.Connection = Depends(database.get_db)):
    data = validate_event(payload)
    cursor = conn.execute(
        "INSERT INTO events (title, event_date, content, location, province, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (
            data["title"],
            data["event_date"],
            data["content"],
            data["location"],
            data["province"],
            _now_iso(),
        ),
    )
    row = conn.execute("SELECT * FROM events WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return events_with_photos(conn, [row])[0]


@api.put("/events/{event_id}")
def update_event(
    event_id: int,
    payload: EventIn,
    conn: sqlite3.Connection = Depends(database.get_db),
):
    row = conn.execute("SELECT id FROM events WHERE id = ?", (event_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="故事不存在")
    data = validate_event(payload)
    conn.execute(
        "UPDATE events SET title = ?, event_date = ?, content = ?, location = ?, "
        "province = ? WHERE id = ?",
        (
            data["title"],
            data["event_date"],
            data["content"],
            data["location"],
            data["province"],
            event_id,
        ),
    )
    updated = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    return events_with_photos(conn, [updated])[0]


@api.delete("/events/{event_id}", status_code=204)
def delete_event(event_id: int, conn: sqlite3.Connection = Depends(database.get_db)):
    row = conn.execute("SELECT id FROM events WHERE id = ?", (event_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="故事不存在")

    filenames = [
        photo["filename"]
        for photo in conn.execute(
            "SELECT filename FROM photos WHERE event_id = ?", (event_id,)
        ).fetchall()
    ]
    conn.execute("DELETE FROM events WHERE id = ?", (event_id,))
    conn.commit()  # 先落库，再删磁盘文件
    delete_photo_files(filenames)


# ---------------------------------------------------------------------------
# 照片
# ---------------------------------------------------------------------------

@api.get("/photos")
def list_photos(
    event_id: Optional[int] = None,
    conn: sqlite3.Connection = Depends(database.get_db),
):
    if event_id is not None:
        rows = conn.execute(
            "SELECT * FROM photos WHERE event_id = ? ORDER BY id DESC", (event_id,)
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM photos ORDER BY id DESC").fetchall()
    return [photo_to_dict(row) for row in rows]


@api.post("/photos", status_code=201)
async def upload_photo(
    file: UploadFile = File(...),
    caption: str = Form(""),
    event_id: Optional[int] = Form(None),
    conn: sqlite3.Connection = Depends(database.get_db),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in config.ALLOWED_IMAGE_EXT:
        raise HTTPException(
            status_code=400, detail="只支持 jpg / png / gif / webp 格式的图片"
        )

    if event_id is not None:
        row = conn.execute("SELECT id FROM events WHERE id = ?", (event_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="故事不存在")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="文件是空的")
    if len(data) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"图片太大了，请控制在 {config.MAX_UPLOAD_BYTES // (1024 * 1024)}MB 以内",
        )

    filename = f"{uuid4().hex}{ext}"
    file_path = config.UPLOAD_DIR / filename
    file_path.write_bytes(data)

    try:
        cursor = conn.execute(
            "INSERT INTO photos (event_id, filename, caption, created_at) VALUES (?, ?, ?, ?)",
            (event_id, filename, caption.strip()[:200], _now_iso()),
        )
    except Exception:
        file_path.unlink(missing_ok=True)
        raise
    row = conn.execute("SELECT * FROM photos WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return photo_to_dict(row)


@api.get("/photos/file/{filename}")
def get_photo_file(filename: str):
    # 文件名由后端生成，这里再做一次校验防止路径穿越
    if "/" in filename or "\\" in filename or filename.startswith("."):
        raise HTTPException(status_code=404, detail="文件不存在")
    path = config.UPLOAD_DIR / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="文件不存在")
    return FileResponse(path)


@api.delete("/photos/{photo_id}", status_code=204)
def delete_photo(photo_id: int, conn: sqlite3.Connection = Depends(database.get_db)):
    row = conn.execute("SELECT * FROM photos WHERE id = ?", (photo_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="照片不存在")
    conn.execute("DELETE FROM photos WHERE id = ?", (photo_id,))
    conn.commit()
    delete_photo_files([row["filename"]])


# ---------------------------------------------------------------------------
# 首页汇总
# ---------------------------------------------------------------------------

@api.get("/summary")
def summary(conn: sqlite3.Connection = Depends(database.get_db)):
    today = date.today()
    settings = database.load_settings(conn)

    ann_rows = conn.execute("SELECT * FROM anniversaries").fetchall()
    anniversaries = [serialize_anniversary(row, today) for row in ann_rows]
    anniversaries.sort(key=anniversary_sort_key)
    upcoming = [
        item
        for item in anniversaries
        if item["days_left"] is not None and item["days_left"] >= 0
    ][:3]

    event_rows = conn.execute(
        "SELECT * FROM events ORDER BY event_date DESC, id DESC LIMIT 3"
    ).fetchall()

    photo_count = conn.execute("SELECT COUNT(*) AS c FROM photos").fetchone()["c"]
    event_count = conn.execute("SELECT COUNT(*) AS c FROM events").fetchone()["c"]
    anniversary_count = conn.execute(
        "SELECT COUNT(*) AS c FROM anniversaries"
    ).fetchone()["c"]
    province_count = conn.execute(
        "SELECT COUNT(DISTINCT province) AS c FROM events WHERE province != ''"
    ).fetchone()["c"]

    return {
        "settings": settings,
        "today": today.isoformat(),
        "next_anniversaries": upcoming,
        "recent_events": events_with_photos(conn, event_rows),
        "photo_count": photo_count,
        "event_count": event_count,
        "anniversary_count": anniversary_count,
        "province_count": province_count,
    }


app.include_router(api)

# 前端静态文件（必须放在所有接口之后挂载）
if config.FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=config.FRONTEND_DIR, html=True), name="frontend")
