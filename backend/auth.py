"""简单的共享口令登录：HMAC 签名 Cookie + 登录失败限流。"""
import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque

from fastapi import Cookie, HTTPException

import config

TOKEN_TTL = config.SESSION_DAYS * 24 * 3600

# 登录失败限流：10 分钟内最多失败 10 次
_RATE_WINDOW = 600
_RATE_MAX_FAILURES = 10
_failures: dict[str, deque[float]] = defaultdict(deque)


def verify_password(password: str) -> bool:
    return hmac.compare_digest(
        password.encode("utf-8"),
        config.APP_PASSWORD.encode("utf-8"),
    )


def create_session_token() -> str:
    """生成无状态登录令牌：<过期时间>:<随机串>.<HMAC 签名>"""
    expires = str(int(time.time()) + TOKEN_TTL)
    payload = f"{expires}:{secrets.token_hex(8)}"
    signature = hmac.new(
        config.SECRET_KEY, payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return f"{payload}.{signature}"


def verify_session_token(token: str | None) -> bool:
    if not token:
        return False
    try:
        payload, signature = token.rsplit(".", 1)
        expected = hmac.new(
            config.SECRET_KEY, payload.encode("utf-8"), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(signature, expected):
            return False
        expires = int(payload.split(":", 1)[0])
        return expires > time.time()
    except (ValueError, TypeError):
        return False


def require_auth(baby_nest_session: str | None = Cookie(default=None)) -> None:
    """FastAPI 依赖：未登录或登录过期时返回 401。"""
    if not verify_session_token(baby_nest_session):
        raise HTTPException(status_code=401, detail="请先登录")


def _recent_failures(ip: str) -> deque[float]:
    bucket = _failures[ip]
    cutoff = time.time() - _RATE_WINDOW
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    return bucket


def ensure_not_limited(ip: str) -> None:
    if len(_recent_failures(ip)) >= _RATE_MAX_FAILURES:
        raise HTTPException(
            status_code=429,
            detail="尝试次数太多啦，休息一会儿再来～",
        )


def record_failure(ip: str) -> None:
    _recent_failures(ip).append(time.time())


def clear_failures(ip: str) -> None:
    _failures.pop(ip, None)
