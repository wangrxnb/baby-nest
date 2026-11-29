"""照片缩略图：上传后后台生成，旧照片首次访问时按需生成。

列表页和详情弹窗只加载 480px 的缩略图，点开大图时才加载原图，
避免一条故事几十张手机原图同时解码把手机内存打满。
"""
import tempfile
from pathlib import Path

import config

try:
    from PIL import Image, ImageOps
except ImportError:  # 没装 Pillow 时退回原图，不影响服务启动
    Image = None
    ImageOps = None

THUMB_SIZE = (480, 480)
JPEG_QUALITY = 82


def is_available() -> bool:
    return Image is not None


def thumb_path(filename: str) -> Path:
    """原图 abc.png -> thumbs/abc.jpg（扩展名统一成 jpg）。"""
    return config.THUMB_DIR / f"{Path(filename).stem}.jpg"


def _safe_source(filename: str) -> Path | None:
    if not filename or Path(filename).name != filename or filename.startswith("."):
        return None
    path = config.UPLOAD_DIR / filename
    return path if path.is_file() else None


def ensure_thumbnail(filename: str) -> Path | None:
    """返回缩略图路径；文件不存在或生成失败时返回 None。"""
    source = _safe_source(filename)
    if source is None or Image is None:
        return None

    destination = thumb_path(filename)
    if destination.is_file():
        return destination

    temp_path = None
    try:
        with Image.open(source) as image:
            image = ImageOps.exif_transpose(image)
            image.thumbnail(THUMB_SIZE)

            if image.mode in ("RGBA", "LA") or (
                image.mode == "P" and "transparency" in image.info
            ):
                rgba = image.convert("RGBA")
                background = Image.new("RGB", rgba.size, (255, 255, 255))
                background.paste(rgba, mask=rgba.split()[-1])
                image = background
            else:
                image = image.convert("RGB")

            destination.parent.mkdir(parents=True, exist_ok=True)
            # 先写临时文件再原子替换，避免并发请求读到半张图
            with tempfile.NamedTemporaryFile(
                dir=destination.parent, suffix=".tmp", delete=False
            ) as temporary:
                temp_path = Path(temporary.name)
                image.save(temporary, "JPEG", quality=JPEG_QUALITY, optimize=True)
            temp_path.replace(destination)
    except Exception:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)
        return None

    return destination
