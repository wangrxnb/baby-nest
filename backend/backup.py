"""一键备份导出：数据库一致性快照 + 照片打包成 zip。

和 deploy/backup.sh 一样使用 SQLite 在线备份 API，服务运行中也能安全导出。
调用方拿到 zip 路径后，应在响应发送完毕后删除临时目录。
"""
import json
import shutil
import sqlite3
import tempfile
import zipfile
from datetime import datetime
from pathlib import Path

import config

RESTORE_GUIDE = """宝宝小窝 · 备份恢复说明
========================

压缩包里有什么
--------------
- baby-nest.db     数据库：纪念日、故事、照片记录、设置
- uploads/         上传的照片原图
- manifest.json    导出时间与文件统计

怎么恢复
--------
1. 先停止正在运行的服务（在启动它的终端按 Ctrl+C）。
2. 把 baby-nest.db 放回数据目录：
   - 本机默认是 backend/data/
   - 服务器上默认是 /var/lib/baby-nest/
3. 把 uploads/ 里的照片放回同一数据目录的 uploads/ 下，同名文件直接覆盖。
4. 重新启动服务，用原来的暗号登录即可。

注意
----
- 数据库和 uploads/ 必须成对恢复，只恢复一半会出现照片打不开（404）。
- 备份不包含登录密钥 secret.key，恢复后重新输入暗号即可，数据不受影响。
"""


def _snapshot_database(destination: Path) -> None:
    """用 SQLite 在线备份 API 生成一致性快照（写入过程中也能安全备份）。"""
    source = sqlite3.connect(config.DB_PATH)
    target = sqlite3.connect(destination)
    try:
        with target:
            source.backup(target)
    finally:
        source.close()
        target.close()


def _photo_files_from_snapshot(database: Path) -> list[Path]:
    """按快照里的照片记录收集文件，保证数据库记录和 uploads 一一对应。"""
    conn = sqlite3.connect(database)
    try:
        filenames = [
            row[0]
            for row in conn.execute("SELECT filename FROM photos ORDER BY id ASC")
            if row[0]
        ]
    finally:
        conn.close()

    files = []
    for filename in filenames:
        # 防止异常记录里出现路径分隔符导致越界读取
        if Path(filename).name != filename:
            continue
        path = config.UPLOAD_DIR / filename
        if path.is_file():
            files.append(path)
    return files


def build_backup_archive() -> tuple[Path, str, Path]:
    """生成备份 zip，返回 (zip 路径, 下载文件名, 临时目录)。

    临时目录由调用方在响应结束后负责清理。
    """
    tmp_dir = Path(tempfile.mkdtemp(prefix="baby-nest-backup-"))
    try:
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        download_name = f"baby-nest-backup-{stamp}.zip"
        archive = tmp_dir / download_name
        db_snapshot = tmp_dir / "baby-nest.db"

        _snapshot_database(db_snapshot)
        photo_files = _photo_files_from_snapshot(db_snapshot)

        manifest = {
            "app": "宝宝小窝",
            "exported_at": datetime.now().isoformat(timespec="seconds"),
            "database": "baby-nest.db",
            "photo_files": len(photo_files),
            "photo_folder": "uploads/",
        }

        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as bundle:
            bundle.write(db_snapshot, "baby-nest.db")
            for photo in photo_files:
                bundle.write(photo, f"uploads/{photo.name}")
            bundle.writestr(
                "manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2)
            )
            bundle.writestr("README-恢复说明.txt", RESTORE_GUIDE)

        return archive, download_name, tmp_dir
    except BaseException:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise
