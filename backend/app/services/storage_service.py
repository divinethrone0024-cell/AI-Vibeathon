"""File storage on local disk.

Layout:   <STORAGE_DIR>/analyses/<analysis_id>/input.<ext>
                                              /output/...   (written by the AI pipeline)
The database stores paths RELATIVE to STORAGE_DIR; absolute paths are never sent to clients.
"""
import logging
import re
import shutil
import uuid
from pathlib import Path

from fastapi import UploadFile

from app.core.config import get_settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)

CHUNK_SIZE = 1024 * 1024  # 1 MB

# extension -> accepted MIME types
ALLOWED_VIDEO_TYPES: dict[str, set[str]] = {
    ".mp4": {"video/mp4"},
    ".mov": {"video/quicktime"},
    ".avi": {"video/x-msvideo", "video/avi", "video/msvideo"},
    ".mkv": {"video/x-matroska"},
    ".webm": {"video/webm"},
}

_ANALYSIS_ID_RE = re.compile(r"^analysis_[0-9a-f]{12}$")
_MOV_ATOMS = {b"ftyp", b"moov", b"mdat", b"free", b"wide", b"skip", b"pnot"}


def new_analysis_id() -> str:
    return f"analysis_{uuid.uuid4().hex[:12]}"


def is_valid_analysis_id(value: str) -> bool:
    return bool(_ANALYSIS_ID_RE.match(value))


def root() -> Path:
    return get_settings().storage_root


def resolve(relative_path: str) -> Path:
    """Relative DB path -> absolute path, refusing anything outside the storage root."""
    base = root()
    full = (base / relative_path).resolve()
    if base != full and base not in full.parents:
        raise AppError(404, "file_not_found", "File not found")
    return full


def relative(absolute: Path) -> str:
    return absolute.resolve().relative_to(root()).as_posix()


def analysis_dir(analysis_id: str) -> Path:
    return root() / "analyses" / analysis_id


def output_dir(analysis_id: str) -> Path:
    return analysis_dir(analysis_id) / "output"


def safe_display_name(filename: str | None) -> str:
    name = Path((filename or "video").replace("\\", "/")).name
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip() or "video"
    return name[:255]


def validate_type(filename: str, content_type: str | None) -> str:
    """Check extension and declared MIME type. Returns the lowercase extension."""
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_VIDEO_TYPES:
        raise AppError(
            415,
            "unsupported_file_type",
            f"Unsupported file extension '{ext or '(none)'}'. Allowed: "
            + ", ".join(sorted(ALLOWED_VIDEO_TYPES)),
        )
    mime = (content_type or "").split(";")[0].strip().lower()
    if mime not in ALLOWED_VIDEO_TYPES[ext]:
        raise AppError(
            415,
            "unsupported_media_type",
            f"Content type '{mime or '(none)'}' does not match a {ext} video",
        )
    return ext


def _looks_like(ext: str, head: bytes) -> bool:
    if ext == ".mp4":
        return head[4:8] == b"ftyp"
    if ext == ".mov":
        return head[4:8] in _MOV_ATOMS
    if ext == ".avi":
        return head[:4] == b"RIFF" and head[8:12] == b"AVI "
    if ext in (".mkv", ".webm"):
        return head[:4] == b"\x1a\x45\xdf\xa3"
    return False


def save_upload(upload: UploadFile, analysis_id: str, ext: str) -> str:
    """Stream the upload to disk, enforcing the size limit. Returns the relative path."""
    max_bytes = get_settings().max_upload_bytes
    directory = analysis_dir(analysis_id)
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / f"input{ext}"

    written = 0
    try:
        with open(target, "wb") as out:
            while chunk := upload.file.read(CHUNK_SIZE):
                if written == 0 and not _looks_like(ext, chunk[:16]):
                    raise AppError(
                        415,
                        "invalid_video_content",
                        f"File content is not a valid {ext} video",
                    )
                written += len(chunk)
                if written > max_bytes:
                    raise AppError(
                        413,
                        "file_too_large",
                        f"File exceeds the {get_settings().max_upload_mb} MB limit",
                    )
                out.write(chunk)
        if written == 0:
            raise AppError(400, "empty_file", "Uploaded file is empty")
    except BaseException:
        remove_analysis_files(analysis_id)
        raise
    return relative(target)


def remove_analysis_files(analysis_id: str) -> None:
    if not is_valid_analysis_id(analysis_id):
        return
    shutil.rmtree(analysis_dir(analysis_id), ignore_errors=True)
