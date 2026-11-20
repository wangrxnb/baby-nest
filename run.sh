#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if [ ! -x ".venv/bin/python" ]; then
    echo "[宝宝小窝] 首次运行，正在创建虚拟环境..."
    python3 -m venv .venv
    ./.venv/bin/pip install -r backend/requirements.txt
fi

if [ ! -f ".env" ]; then
    cp .env.example .env
    echo "[宝宝小窝] 已生成 .env，默认暗号是 baby520，建议先修改。"
fi

echo "[宝宝小窝] 启动中... 在浏览器打开 http://localhost:8000"
echo "[宝宝小窝] 日志同时写入 backend/data/logs/server.log"
exec ./.venv/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000 --log-config backend/logging.json
