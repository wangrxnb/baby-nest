#!/usr/bin/env bash
# 宝宝小窝 - 数据备份
# 备份内容：数据库一致性快照 + uploads 照片 + secret.key
# 可用环境变量：BABY_NEST_DATA（默认 /var/lib/baby-nest）、BACKUP_DIR、KEEP_DAYS
set -euo pipefail

DATA_DIR="${BABY_NEST_DATA:-/var/lib/baby-nest}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/baby-nest}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [[ ! -f "$DATA_DIR/baby-nest.db" ]]; then
    echo "找不到数据库：$DATA_DIR/baby-nest.db" >&2
    exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# 用 SQLite 在线备份 API 生成一致性快照，服务运行中也可以安全备份
python3 - "$DATA_DIR/baby-nest.db" "$TMP/baby-nest.db" <<'PY'
import sqlite3
import sys

source = sqlite3.connect(sys.argv[1])
target = sqlite3.connect(sys.argv[2])
with target:
    source.backup(target)
source.close()
target.close()
PY

ARCHIVE="$BACKUP_DIR/baby-nest-$STAMP.tar.gz"
TAR_ARGS=(-czf "$ARCHIVE" -C "$TMP" baby-nest.db)

if [[ -d "$DATA_DIR/uploads" ]]; then
    TAR_ARGS+=(-C "$DATA_DIR" uploads)
fi
if [[ -f "$DATA_DIR/secret.key" ]]; then
    TAR_ARGS+=(-C "$DATA_DIR" secret.key)
fi

tar "${TAR_ARGS[@]}"
chmod 600 "$ARCHIVE"

# 只保留最近 KEEP_DAYS 天
find "$BACKUP_DIR" -maxdepth 1 -name 'baby-nest-*.tar.gz' -mtime +"$((KEEP_DAYS - 1))" -delete

echo "备份完成：$ARCHIVE"
