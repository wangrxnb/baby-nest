"""日志文件 handler。

由 backend/logging.json 引用（logging.config.dictConfig 的 "()" 工厂），
让 uvicorn 的日志在输出到控制台的同时，也写入 backend/data/logs/server.log。
"""
import logging
from logging.handlers import RotatingFileHandler

import config

# 跟随数据目录：默认 backend/data/logs，设置了 BABY_NEST_DATA 时也自动跟随
LOG_DIR = config.DATA_DIR / "logs"
LOG_FILE = LOG_DIR / "server.log"


def file_handler() -> logging.Handler:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(
        LOG_FILE,
        maxBytes=2 * 1024 * 1024,
        backupCount=3,
        encoding="utf-8",
    )
    handler.setFormatter(
        logging.Formatter("%(asctime)s %(levelname)-8s [%(name)s] %(message)s")
    )
    return handler
