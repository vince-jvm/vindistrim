from __future__ import annotations

import hashlib
import hmac
import json
import math
import os
import queue
import re
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any


HOST = os.environ.get("MARKETING_RENDERER_HOST", "127.0.0.1")
PORT = int(os.environ.get("MARKETING_RENDERER_PORT", "8002"))
EXPECTED_SUPABASE_URL = os.environ.get("MARKETING_SUPABASE_URL", "").rstrip("/")
EXPECTED_SUPABASE_ANON_KEY = os.environ.get("MARKETING_SUPABASE_ANON_KEY", "")
DATABASE = Path(os.environ.get("MARKETING_RENDERER_DATABASE", "/var/lib/vindi-marketing-renderer/jobs.sqlite3"))
MAX_JSON_BYTES = 64 * 1024
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_AUDIO_BYTES = 15 * 1024 * 1024
MAX_VIDEO_BYTES = 24 * 1024 * 1024
MAX_MODEL_REQUEST_BYTES = 512 * 1024
MAX_MODEL_RESPONSE_BYTES = 4 * 1024 * 1024
JOBS: queue.Queue[str] = queue.Queue()
JOB_PAYLOADS: dict[str, dict[str, Any]] = {}
UUID_PATTERN = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", re.I)
ALLOWED_TRANSITIONS = {"Cut", "Fade", "Slide"}


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE, timeout=30)
    connection.row_factory = sqlite3.Row
    return connection


def initialize() -> None:
    DATABASE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(DATABASE.parent, 0o700)
    with _connect() as connection:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("""CREATE TABLE IF NOT EXISTS renders (
            render_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            project_id TEXT NOT NULL,
            request_hash TEXT NOT NULL,
            request_json TEXT NOT NULL,
            usage_id TEXT NOT NULL,
            remaining INTEGER NOT NULL,
            status TEXT NOT NULL,
            error TEXT,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        )""")
        connection.execute("CREATE INDEX IF NOT EXISTS renders_owner_idx ON renders(user_id, project_id, created_at DESC)")
    os.chmod(DATABASE, 0o600)


def _json_request(url: str, method: str, headers: dict[str, str], body: bytes | None = None, timeout: int = 20) -> Any:
    request = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = response.read(1024 * 1024)
    except urllib.error.HTTPError as error:
        message = error.read(2048).decode("utf-8", "replace")
        raise RuntimeError(f"Supabase request failed ({error.code}): {message[:300]}") from error
    except (urllib.error.URLError, TimeoutError) as error:
        raise RuntimeError("Supabase is temporarily unavailable.") from error
    return json.loads(payload) if payload else None


def _supabase_context(base_url: str, api_key: str, access_token: str, project_id: str) -> tuple[dict[str, Any], dict[str, str]]:
    parsed = urllib.parse.urlparse(base_url)
    if (not EXPECTED_SUPABASE_URL or base_url.rstrip("/") != EXPECTED_SUPABASE_URL
            or parsed.scheme != "https" or not parsed.hostname or not parsed.hostname.endswith(".supabase.co")):
        raise ValueError("Request does not match the configured HTTPS Supabase project.")
    if EXPECTED_SUPABASE_ANON_KEY and not hmac.compare_digest(api_key, EXPECTED_SUPABASE_ANON_KEY):
        raise PermissionError("Invalid Supabase API key.")
    if parsed.path or parsed.query or parsed.fragment:
        raise ValueError("Invalid Supabase project URL.")
    headers = {"apikey": api_key, "Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
    user = _json_request(f"{base_url.rstrip('/')}/auth/v1/user", "GET", headers)
    user_id = user.get("id") if isinstance(user, dict) else None
    if not isinstance(user_id, str) or not UUID_PATTERN.fullmatch(user_id):
        raise PermissionError("Authentication required.")
    query = urllib.parse.urlencode({"id": f"eq.{project_id}", "select": "id,user_id,config"})
    projects = _json_request(f"{base_url.rstrip('/')}/rest/v1/marketing_studio_projects?{query}", "GET", headers)
    if not isinstance(projects, list) or not projects or projects[0].get("user_id") != user_id:
        raise PermissionError("Project not found.")
    return projects[0], {**headers, "user_id": user_id, "base_url": base_url.rstrip("/")}


def _assert_video_reservation(headers: dict[str, str], base_url: str, project_id: str, usage_id: str) -> None:
    if not UUID_PATTERN.fullmatch(usage_id):
        raise PermissionError("Video credit reservation is required.")
    query = urllib.parse.urlencode({
        "id": f"eq.{usage_id}", "project_id": f"eq.{project_id}", "usage_kind": "eq.video",
        "status": "eq.reserved", "select": "id",
    })
    rows = _json_request(f"{base_url}/rest/v1/marketing_studio_usage?{query}", "GET", headers)
    if not isinstance(rows, list) or not rows:
        raise PermissionError("A reserved video credit is required.")


def validate_media_url(value: Any, base_url: str, user_id: str, project_id: str, *, audio: bool = False) -> str:
    if value in (None, ""):
        return ""
    if not isinstance(value, str) or len(value) > 4096:
        raise ValueError("Invalid media URL.")
    parsed = urllib.parse.urlparse(value)
    expected_host = urllib.parse.urlparse(base_url).hostname
    allowed_prefixes = [f"/storage/v1/object/sign/marketing-studio/{user_id}/{project_id}/"]
    if audio:
        allowed_prefixes = [f"/storage/v1/object/sign/marketing-studio/{user_id}/{project_id}/"]
    if parsed.scheme != "https" or parsed.hostname != expected_host or not any(parsed.path.startswith(prefix) for prefix in allowed_prefixes):
        raise ValueError("Media must be an authenticated VindiStream Marketplace or Studio asset.")
    return value


def validate_upload_url(value: Any, base_url: str, user_id: str, project_id: str, render_id: str) -> str:
    if not isinstance(value, str) or len(value) > 4096:
        raise ValueError("A signed output upload URL is required.")
    parsed = urllib.parse.urlparse(value)
    expected_host = urllib.parse.urlparse(base_url).hostname
    expected_path = f"/storage/v1/object/upload/sign/marketing-studio/{user_id}/{project_id}/{render_id}.mp4"
    if parsed.scheme != "https" or parsed.hostname != expected_host or parsed.path != expected_path or not urllib.parse.parse_qs(parsed.query).get("token"):
        raise ValueError("The output URL is not a valid signed Studio upload.")
    return value


def _download(url: str, destination: Path, limit: int, allowed_types: tuple[str, ...]) -> bool:
    if not url:
        return False
    request = urllib.request.Request(url, headers={"User-Agent": "VindiStream-Marketing-Renderer/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        content_type = response.headers.get_content_type()
        if not any(content_type == allowed_type or (allowed_type.endswith("/*") and content_type.startswith(allowed_type[:-1])) for allowed_type in allowed_types):
            raise ValueError("The uploaded media has an unsupported content type.")
        length = response.headers.get("Content-Length")
        if length and int(length) > limit:
            raise ValueError("The uploaded media exceeds its size limit.")
        total = 0
        with destination.open("wb") as output:
            while chunk := response.read(64 * 1024):
                total += len(chunk)
                if total > limit:
                    raise ValueError("The uploaded media exceeds its size limit.")
                output.write(chunk)
    return True


def _wrap_text(value: str, width: int, max_lines: int = 3) -> str:
    words = value.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) > width and current:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    return "\n".join(lines[:max_lines])


def _split_subtitle_phrases(value: str, max_chars: int = 42) -> list[str]:
    phrases: list[str] = []
    for sentence in re.split(r"(?<=[.!?;,:])\s+", value.strip()):
        words = sentence.split()
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if len(candidate) > max_chars and current:
                phrases.append(current)
                current = word
            else:
                current = candidate
        if current:
            phrases.append(current)
    return phrases


def _subtitle_intervals(value: str, duration: float) -> list[tuple[str, float, float]]:
    phrases = _split_subtitle_phrases(value)
    if not phrases:
        return []
    word_counts = [max(1, len(phrase.split())) for phrase in phrases]
    total_words = sum(word_counts)
    speech_duration = min(duration, max(2.0, total_words / 2.0))
    cursor = 0.0
    intervals = []
    for phrase, word_count in zip(phrases, word_counts):
        end = cursor + speech_duration * word_count / total_words
        intervals.append((phrase, cursor, end))
        cursor = end
    return intervals


def _simple_ffmpeg_args(source_video: Path | None, image_paths: list[Path], music: Path, duration: float, orientation: str, output: Path, video_clips: list[tuple[Path, float, float]] | None = None) -> list[str]:
    if orientation == "landscape":
        width, height = 1920, 1080
    elif orientation == "square":
        width, height = 1080, 1080
    else:
        width, height = 1080, 1920

    args = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-threads", "2"]
    if video_clips:
        if len(video_clips) > 5:
            raise ValueError("A joined video can contain up to five clips.")
        clip_filters = []
        elapsed = 0.0
        for index, (clip_path, trim_start, trim_end) in enumerate(video_clips):
            if trim_start < 0 or trim_end <= trim_start:
                raise ValueError("Each clip needs a valid start and end trim point.")
            args.extend(["-i", str(clip_path)])
            clip_duration = trim_end - trim_start
            elapsed += clip_duration
            clip_filters.append(
                f"[{index}:v]trim=start={trim_start:.3f}:end={trim_end:.3f},setpts=PTS-STARTPTS,"
                f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},"
                f"fps=30,setsar=1,format=yuv420p[v{index}]"
            )
        if elapsed < 1 or elapsed > 60:
            raise ValueError("Joined clips must be between 1 and 60 seconds after trimming.")
        clip_filters.append(f"{''.join(f'[v{index}]' for index in range(len(video_clips)))}concat=n={len(video_clips)}:v=1:a=0[outv]")
        music_index = len(video_clips)
        video_filter = ";".join(clip_filters)
    elif source_video:
        args.extend(["-stream_loop", "-1", "-i", str(source_video)])
        music_index = 1
        video_filter = f"[0:v]scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},fps=30,setsar=1,format=yuv420p,trim=duration={duration:.3f},setpts=PTS-STARTPTS[outv]"
    else:
        if not image_paths or len(image_paths) > 6:
            raise ValueError("A simple video export requires one to six photos or one source video.")
        scene_duration = duration / len(image_paths)
        for image_path in image_paths:
            args.extend(["-loop", "1", "-framerate", "30", "-t", f"{scene_duration:.3f}", "-i", str(image_path)])
        music_index = len(image_paths)
        scene_filters = []
        for index in range(len(image_paths)):
            scene_filters.append(
                f"[{index}:v]scale={width}:{height}:force_original_aspect_ratio=increase,"
                f"crop={width}:{height},fps=30,setsar=1,format=yuv420p,"
                f"trim=duration={scene_duration:.3f},setpts=PTS-STARTPTS[v{index}]"
            )
        if len(image_paths) == 1:
            scene_filters.append("[v0]null[outv]")
        else:
            scene_filters.append(f"{''.join(f'[v{index}]' for index in range(len(image_paths)))}concat=n={len(image_paths)}:v=1:a=0[outv]")
        video_filter = ";".join(scene_filters)

    args.extend(["-stream_loop", "-1", "-i", str(music)])
    audio_filter = f"[{music_index}:a]atrim=duration={duration:.3f},asetpts=PTS-STARTPTS,volume=1,afade=t=out:st={max(0, duration - 0.6):.3f}:d=0.6[outa]"
    args.extend([
        "-filter_complex", f"{video_filter};{audio_filter}",
        "-map", "[outv]", "-map", "[outa]", "-c:a", "aac", "-b:a", "128k",
        "-t", f"{duration:.3f}", "-r", "30", "-c:v", "libx264", "-preset", "ultrafast",
        "-crf", "27", "-maxrate", "2200k", "-bufsize", "4400k", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(output),
    ])
    return args


def _upload_render_output(payload: dict[str, Any], output: Path) -> None:
    if output.stat().st_size > MAX_VIDEO_BYTES:
        raise RuntimeError("Rendered MP4 exceeds the private Storage file size limit.")
    request = urllib.request.Request(payload["upload_url"], data=output.read_bytes(), headers={"apikey": payload["supabase_api_key"], "Content-Type": "video/mp4", "x-upsert": "false"}, method="PUT")
    with urllib.request.urlopen(request, timeout=90) as response:
        if response.status not in (200, 201):
            raise RuntimeError("Private MP4 upload failed.")


def _probe_duration(path: Path) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        check=True,
        timeout=30,
        capture_output=True,
        text=True,
    )
    try:
        duration = float(result.stdout.strip())
    except ValueError as error:
        raise ValueError("Could not read the uploaded clip duration.") from error
    if not duration > 0:
        raise ValueError("The uploaded clip has no video duration.")
    return duration


def _write_text(directory: Path, name: str, text: str) -> str:
    path = directory / f"{name}.txt"
    path.write_text(text.replace("\x00", "")[:500], encoding="utf-8")
    return str(path)


def _drawtext(label: str, text_path: str, y: int, size: int, color: str = "white", x: str = "70", enable: str | None = None) -> str:
    font = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    if not Path(font).exists():
        font = "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf"
    value = (f"drawtext=fontfile={font}:textfile={text_path}:expansion=none:"
             f"fontcolor={color}:fontsize={size}:x={x}:y={y}:line_spacing=16:"
             "box=1:boxcolor=black@0.22:boxborderw=14")
    return f"{value}:enable='{enable}'" if enable else value


def _render(payload: dict[str, Any], job_id: str) -> None:
    with tempfile.TemporaryDirectory(prefix="vindi-render-") as temp_name:
        directory = Path(temp_name)
        logo = directory / "business-logo"
        music = directory / "music-track"
        voiceover = directory / "voiceover.mp3"
        source_video = directory / "source-video.mp4"
        image_urls = payload.get("image_urls") or ([payload["image_url"]] if payload.get("image_url") else [])
        if not isinstance(image_urls, list) or len(image_urls) > 6:
            raise ValueError("A video can contain at most six scene photos.")
        image_paths = []
        for index, image_url in enumerate(image_urls):
            image_path = directory / f"product-{index}"
            if _download(image_url, image_path, MAX_IMAGE_BYTES, ("image/jpeg", "image/png", "image/webp")):
                image_paths.append(image_path)
        video_clips: list[tuple[Path, float, float]] = []
        clip_inputs = payload.get("video_clips") or []
        if not isinstance(clip_inputs, list) or len(clip_inputs) > 5:
            raise ValueError("A joined video can contain up to five clips.")
        for index, item in enumerate(clip_inputs):
            if not isinstance(item, dict):
                raise ValueError("Invalid video clip.")
            clip_path = directory / f"video-clip-{index}.mp4"
            if not _download(item.get("url", ""), clip_path, MAX_VIDEO_BYTES, ("video/mp4", "application/octet-stream")):
                raise ValueError("Could not load one of the uploaded video clips.")
            trim_start = float(item.get("trim_start", 0))
            trim_end = float(item.get("trim_end", 0))
            actual_duration = _probe_duration(clip_path)
            if trim_start < 0 or trim_end <= trim_start or trim_end > actual_duration + 0.05:
                raise ValueError("A clip trim point is outside the uploaded video duration.")
            video_clips.append((clip_path, trim_start, min(trim_end, actual_duration)))
        has_logo = _download(payload["logo_url"], logo, MAX_IMAGE_BYTES, ("image/jpeg", "image/png", "image/webp"))
        has_music = _download(payload["music_url"], music, MAX_AUDIO_BYTES, ("audio/*", "application/octet-stream"))
        has_voiceover = _download(payload["voiceover_url"], voiceover, MAX_AUDIO_BYTES, ("audio/*", "application/octet-stream"))
        has_source_video = _download(payload["source_video_url"], source_video, MAX_VIDEO_BYTES, ("video/mp4", "application/octet-stream"))
        scene_count = 1 if has_source_video else len(image_paths)

        duration = float(payload["duration"]) if payload.get("simple_export") else int(payload["duration"])
        orientation = payload.get("video_orientation", "portrait")
        if payload.get("simple_export"):
            source_count = sum((bool(has_source_video), bool(image_paths), bool(video_clips)))
            if source_count != 1 or not has_music:
                raise ValueError("A simple export requires clips or photos, plus background music.")
            output = directory / f"{job_id}.mp4"
            args = _simple_ffmpeg_args(source_video if has_source_video else None, image_paths, music, duration, orientation, output, video_clips)
            subprocess.run(args, check=True, timeout=duration + 180, capture_output=True)
            _upload_render_output(payload, output)
            return
        if orientation == "landscape":
            width, height = 1920, 1080
            frame_x, frame_y, frame_w, frame_h = 52, 132, 966, 816
            hero_x, hero_y, hero_w, hero_h = 70, 150, 930, 780
            business_x, business_y = "1080", 74
            scene_x, scene_y, scene_size, scene_chars = "1080", 220, 58, 23
            product_x, product_y, product_size = "1080", 510, 38
            caption_x, caption_y, caption_size = "1080", 585, 27
            price_x, price_y, price_size = "1080", 790, 52
            contact_x, contact_y, contact_size = "1080", 940, 25
            logo_x = "1080"
        elif orientation == "square":
            width, height = 1080, 1080
            frame_x, frame_y, frame_w, frame_h = 52, 126, 976, 486
            hero_x, hero_y, hero_w, hero_h = 72, 146, 936, 446
            business_x, business_y = "72", 66
            scene_x, scene_y, scene_size, scene_chars = "72", 628, 42, 29
            product_x, product_y, product_size = "72", 758, 32
            caption_x, caption_y, caption_size = "72", 812, 25
            price_x, price_y, price_size = "72", 930, 44
            contact_x, contact_y, contact_size = "72", 1014, 21
            logo_x = "72"
        else:
            width, height = 1080, 1920
            frame_x, frame_y, frame_w, frame_h = 52, 188, 976, 784
            hero_x, hero_y, hero_w, hero_h = 80, 216, 920, 728
            business_x, business_y = "72", 72
            scene_x, scene_y, scene_size, scene_chars = "80", 1000, 46, 27
            product_x, product_y, product_size = "72", 1190, 40
            caption_x, caption_y, caption_size = "72", 1260, 31
            price_x, price_y, price_size = "72", 1540, 52
            contact_x, contact_y, contact_size = "72", 1788, 28
            logo_x = "74"

        background = "0x" + payload["primary"].lstrip("#")
        accent_color = "0x" + payload["accent"].lstrip("#")
        music_volume = min(1.0, max(0.0, float(payload.get("music_volume", 0.18))))
        voiceover_volume = min(1.0, max(0.0, float(payload.get("voiceover_volume", 1.0))))
        transition_duration = 0.45
        scene_duration = (duration + max(0, scene_count - 1) * transition_duration) / max(1, scene_count)
        args = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-threads", "2", "-f", "lavfi", "-i", f"color=c={background}:s={width}x{height}:r=30:d={duration}"]
        logo_index: int | None = None
        music_index: int | None = None
        if has_source_video:
            args.extend(["-stream_loop", "-1", "-i", str(source_video)])
        else:
            for image_path in image_paths:
                args.extend(["-loop", "1", "-framerate", "30", "-t", f"{scene_duration:.3f}", "-i", str(image_path)])
        scene_input_count = 1 if has_source_video else len(image_paths)
        if has_logo:
            logo_index = 1 + scene_input_count
            args.extend(["-loop", "1", "-t", str(duration), "-i", str(logo)])
        if has_music:
            music_index = 1 + scene_input_count + int(has_logo)
            args.extend(["-stream_loop", "-1", "-i", str(music)])
        voiceover_index: int | None = None
        if has_voiceover:
            voiceover_index = 1 + scene_input_count + int(has_logo) + int(has_music)
            args.extend(["-i", str(voiceover)])

        filters: list[str] = [f"[0:v]drawbox=x=0:y=0:w={width}:h=18:color={accent_color}@1:t=fill,drawbox=x={frame_x}:y={frame_y}:w={frame_w}:h={frame_h}:color=white@0.30:t=4[flyerbase]"]
        current = "flyerbase"
        slideshow = ""
        if scene_count:
            slide_labels = []
            for index in range(scene_count):
                label = f"slide{index}"
                input_index = 1 if has_source_video else index + 1
                filters.append(f"[{input_index}:v]scale={hero_w}:{hero_h}:force_original_aspect_ratio=decrease,pad={hero_w}:{hero_h}:(ow-iw)/2:(oh-ih)/2:color={background},setsar=1,fps=30,format=yuv420p,trim=duration={scene_duration:.3f},setpts=PTS-STARTPTS[{label}]")
                slide_labels.append(label)
            slideshow = slide_labels[0]
            for index in range(1, len(slide_labels)):
                next_label = f"montage{index}"
                offset = index * (scene_duration - transition_duration)
                filters.append(f"[{slideshow}][{slide_labels[index]}]xfade=transition=fade:duration={transition_duration}:offset={offset:.3f}[{next_label}]")
                slideshow = next_label
            filters.append(f"[{current}][{slideshow}]overlay={hero_x}:{hero_y}:shortest=1[hero]")
            current = "hero"
        if logo_index is not None:
            filters.append(f"[{logo_index}:v]scale=136:88:force_original_aspect_ratio=decrease[logo]")
            filters.append(f"[{current}][logo]overlay={logo_x}:58:shortest=1[vlogo]")
            current = "vlogo"

        text_items = [
            ("business", _wrap_text(payload["business_name"] or "Your business", 30, 1), business_y, 34, accent_color, business_x),
            ("product", _wrap_text(payload["product_name"], 32 if orientation != "landscape" else 22, 1), product_y, product_size, accent_color, product_x),
            ("caption", _wrap_text(payload["caption"], 48 if orientation != "landscape" else 30, 3), caption_y, caption_size, "white", caption_x),
            ("price", _wrap_text(payload["price"], 24, 1), price_y, price_size, accent_color, price_x),
            ("contact", _wrap_text(payload["contact"] or "Message us to order", 34 if orientation != "landscape" else 30, 1), contact_y, contact_size, "white", contact_x),
        ]
        for index, (name, text, y, size, color, x) in enumerate(text_items):
            if not text:
                continue
            label = f"text{index}"
            filters.append(f"[{current}]{_drawtext(label, _write_text(directory, name, text), y, size, color, x)}[{label}]")
            current = label
        scene_captions = payload.get("scene_captions") or []
        for index in range(scene_count):
            scene_text = scene_captions[index].strip() if index < len(scene_captions) and isinstance(scene_captions[index], str) else ""
            scene_text = scene_text or payload["headline"] or payload["product_name"] or "A good find, made nearby."
            scene_label = f"sceneText{index}"
            if scene_count == 1:
                scene_start, scene_end = 0, duration
            else:
                step = scene_duration - transition_duration
                scene_start = 0 if index == 0 else index * step + transition_duration / 2
                scene_end = duration if index == scene_count - 1 else (index + 1) * step + transition_duration / 2
            enabled = f"between(t\\,{scene_start:.3f}\\,{scene_end:.3f})"
            scene_size = 48 if orientation == "portrait" else 44 if orientation == "square" else 54
            scene_text_color = accent_color
            filters.append(f"[{current}]{_drawtext(scene_label, _write_text(directory, scene_label, _wrap_text(scene_text, scene_chars, 2)), scene_y, scene_size, scene_text_color, scene_x, enabled)}[{scene_label}]")
            current = scene_label
        if payload.get("subtitles_enabled") and payload["voiceover_script"]:
            subtitle_y = hero_y + hero_h - (104 if orientation == "portrait" else 80)
            subtitle_size = 34 if orientation == "portrait" else 30
            subtitle_width = 46 if orientation == "portrait" else 58
            for index, (phrase, start, end) in enumerate(_subtitle_intervals(payload["voiceover_script"], duration)):
                subtitle_label = f"subtitle{index}"
                enabled = f"between(t\\,{start:.3f}\\,{end:.3f})"
                filters.append(f"[{current}]{_drawtext(subtitle_label, _write_text(directory, subtitle_label, _wrap_text(phrase, subtitle_width, 2)), subtitle_y, subtitle_size, 'white', '(w-text_w)/2', enabled)}[{subtitle_label}]")
                current = subtitle_label
        if payload["transition"] == "Fade":
            filters.append(f"[{current}]fade=t=in:st=0:d=0.6,fade=t=out:st={duration - 0.6}:d=0.6[outv]")
        else:
            filters.append(f"[{current}]null[outv]")

        if payload["voiceover_script"] and not has_voiceover:
            tts = shutil.which("espeak-ng")
            if not tts:
                raise RuntimeError("Local voiceover is unavailable; install espeak-ng or remove the voiceover script.")
            voice = directory / "voiceover.wav"
            subprocess.run([tts, "-v", "en", "-s", "145", "-w", str(voice), payload["voiceover_script"][:500]], check=True, timeout=30, capture_output=True)
            voiceover_index = 1 + scene_input_count + int(has_logo) + int(has_music)
            args.extend(["-i", str(voice)])
        audio_index = voiceover_index if voiceover_index is not None else music_index
        if music_index is not None and voiceover_index is not None:
            filters.extend([f"[{music_index}:a]volume={music_volume:.2f}[bgm]", f"[{voiceover_index}:a]volume={voiceover_volume:.2f}[voice]"])
            if payload.get("auto_balance_music"):
                filters.append("[bgm][voice]sidechaincompress=threshold=0.025:ratio=8:attack=20:release=350[ducked]")
                filters.append("[ducked][voice]amix=inputs=2:duration=longest:dropout_transition=2,afade=t=out:st=" + str(duration - 0.6) + ":d=0.6[outa]")
            else:
                filters.append("[bgm][voice]amix=inputs=2:duration=longest:dropout_transition=2,afade=t=out:st=" + str(duration - 0.6) + ":d=0.6[outa]")
        elif audio_index is not None:
            volume = f"{voiceover_volume:.2f}" if voiceover_index is not None else f"{music_volume:.2f}"
            filters.append(f"[{audio_index}:a]volume={volume},afade=t=out:st={duration - 0.6}:d=0.6[outa]")

        output = directory / f"{job_id}.mp4"
        args.extend(["-filter_complex", ";".join(filters), "-map", "[outv]"])
        if audio_index is not None:
            args.extend(["-map", "[outa]", "-c:a", "aac", "-b:a", "96k"])
        else:
            args.append("-an")
        args.extend(["-t", str(duration), "-r", "30", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "27", "-maxrate", "2200k", "-bufsize", "4400k", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)])
        subprocess.run(args, check=True, timeout=duration + 180, capture_output=True)
        _upload_render_output(payload, output)


def _update_job(job_id: str, status: str, error: str | None = None) -> None:
    with _connect() as connection:
        connection.execute("UPDATE renders SET status=?, error=?, request_json=CASE WHEN ? IN ('completed','failed') THEN '{}' ELSE request_json END, updated_at=? WHERE render_id=?", (status, error, status, int(time.time()), job_id))


def _worker() -> None:
    while True:
        job_id = JOBS.get()
        try:
            with _connect() as connection:
                row = connection.execute("SELECT status FROM renders WHERE render_id=?", (job_id,)).fetchone()
            payload = JOB_PAYLOADS.pop(job_id, None)
            if not row or row["status"] not in ("queued", "running") or payload is None:
                _update_job(job_id, "failed", "Renderer restarted before the job completed; retry the render.")
                continue
            _update_job(job_id, "running")
            _render(payload, job_id)
            _update_job(job_id, "completed")
        except Exception as error:
            _update_job(job_id, "failed", str(error)[:400])
        finally:
            JOBS.task_done()


def _forward_rtmp_event(action: str, form: dict[str, str]) -> None:
    supabase_url = EXPECTED_SUPABASE_URL
    anon_key = EXPECTED_SUPABASE_ANON_KEY
    webhook_secret = os.environ.get("RTMP_WEBHOOK_SECRET", "")
    stream_key = form.get("name", "")
    allow_unregistered = os.environ.get("ALLOW_UNREGISTERED_RTMP", "false").lower() == "true"
    if allow_unregistered and re.fullmatch(r"live_[a-z0-9]{24}", stream_key):
        return
    if not supabase_url or not anon_key or not webhook_secret or not re.fullmatch(r"live_[a-z0-9]{24}", stream_key):
        raise PermissionError("RTMP callback configuration or stream key is invalid.")
    body = {
        "action": action,
        "stream_key": stream_key,
        "addr": form.get("addr", "")[:64],
        "encoder": form.get("flashver", "")[:160],
        "bitrate": form.get("bitrate", ""),
        "frame_rate": form.get("frame_rate", ""),
        "resolution": form.get("resolution", ""),
        "video_codec": form.get("video_codec", ""),
        "audio_codec": form.get("audio_codec", ""),
    }
    headers = {
        "apikey": anon_key,
        "x-rtmp-webhook-secret": webhook_secret,
        "Content-Type": "application/json",
    }
    result = _json_request(f"{supabase_url}/functions/v1/rtmp-verify", "POST", headers, json.dumps(body).encode())
    if not isinstance(result, dict) or not result.get("success") or (action == "webhook_connect" and not result.get("allowed")):
        raise PermissionError("Supabase rejected this RTMP stream key.")


class Handler(BaseHTTPRequestHandler):
    server_version = "VindiMarketingRenderer/1.0"

    def log_message(self, format_string: str, *args: Any) -> None:
        print(f"{self.log_date_time_string()} {self.address_string()} {format_string % args}", flush=True)

    def _send(self, status: int, data: dict[str, Any]) -> None:
        body = json.dumps(data, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _authenticated(self, project_id: str) -> tuple[dict[str, Any], dict[str, str]] | None:
        token = self.headers.get("Authorization", "")
        if not token.lower().startswith("bearer "):
            self._send(401, {"error": "Authentication required."})
            return None
        api_key = self.headers.get("apikey", "")
        if len(api_key) < 20:
            self._send(401, {"error": "Supabase API key is required."})
            return None
        base_url = self.headers.get("X-Supabase-Url", "")
        access_token = token[7:].strip()
        try:
            record, headers = _supabase_context(base_url, api_key, access_token, project_id)
            return record, {**headers, "access_token": access_token}
        except PermissionError as error:
            self._send(401 if str(error) == "Authentication required." else 404, {"error": str(error)})
        except Exception as error:
            self._send(502, {"error": str(error)[:300]})
        return None

    def do_GET(self) -> None:
        if self.path == "/healthz":
            self._send(200, {"status": "ok", "ffmpeg": bool(shutil.which("ffmpeg"))})
            return
        parsed = urllib.parse.urlparse(self.path)
        match = re.fullmatch(r"/api/v1/renders/([0-9a-fA-F-]{36})", parsed.path)
        query = urllib.parse.parse_qs(parsed.query)
        if not match or not query.get("project_id"):
            self._send(404, {"error": "Not found."})
            return
        render_id = match.group(1).lower()
        project_id = query["project_id"][0]
        context = self._authenticated(project_id)
        if not context:
            return
        project, auth = context
        if (project.get("config") or {}).get("renderId") != render_id:
            self._send(404, {"error": "Render not found for this project."})
            return
        with _connect() as connection:
            row = connection.execute("SELECT user_id,project_id,status,error,usage_id,remaining FROM renders WHERE render_id=?", (render_id,)).fetchone()
        if not row or row["user_id"] != auth["user_id"] or row["project_id"] != project_id:
            self._send(404, {"error": "Render not found."})
            return
        self._send(200, {"render_id": render_id, "status": row["status"], "error": row["error"], "usage_id": row["usage_id"], "remaining": row["remaining"]})

    def _ollama_chat(self) -> None:
        expected_token = os.environ.get("OLLAMA_PROXY_TOKEN", "")
        supplied_token = self.headers.get("Authorization", "")
        if not expected_token or not hmac.compare_digest(supplied_token, f"Bearer {expected_token}"):
            self._send(401, {"error": "Authentication required."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_MODEL_REQUEST_BYTES:
                self._send(413, {"error": "Model request is too large."})
                return
            payload = json.loads(self.rfile.read(length))
            if (not isinstance(payload, dict) or payload.get("stream") is not False
                    or payload.get("format") != "json" or not isinstance(payload.get("model"), str)
                    or len(payload["model"]) > 120 or not isinstance(payload.get("messages"), list)
                    or len(payload["messages"]) > 12):
                self._send(400, {"error": "Invalid model request."})
                return
            upstream = urllib.parse.urlparse(os.environ.get("OLLAMA_UPSTREAM_URL", "http://127.0.0.1:11434/api/chat"))
            if upstream.scheme != "http" or upstream.hostname not in ("127.0.0.1", "localhost", "::1") or upstream.username or upstream.password:
                self._send(503, {"error": "Ollama must listen on the Linode loopback interface."})
                return
            options = payload.get("options") if isinstance(payload.get("options"), dict) else {}
            payload["options"] = {**options, "num_predict": min(4096, max(1, int(options.get("num_predict", 1200))))}
            request = urllib.request.Request(
                urllib.parse.urlunparse(upstream),
                data=json.dumps(payload, separators=(",", ":")).encode(),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=120) as response:
                output = response.read(MAX_MODEL_RESPONSE_BYTES + 1)
            if len(output) > MAX_MODEL_RESPONSE_BYTES:
                self._send(502, {"error": "Model response exceeded the configured limit."})
                return
            result = json.loads(output)
            if not isinstance(result, dict):
                self._send(502, {"error": "Model returned an invalid response."})
                return
            self._send(200, result)
        except (urllib.error.URLError, TimeoutError):
            self._send(502, {"error": "Local Ollama is unavailable or timed out."})
        except (ValueError, json.JSONDecodeError):
            self._send(400, {"error": "Invalid JSON model request."})
        except Exception:
            self._send(502, {"error": "Model inference failed."})

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path.rstrip("/") or "/"
        if path == "/ollama/api/chat":
            self._ollama_chat()
            return
        if path.startswith("/rtmp/") or path == "/rtmp":
            callback_map = {
                "/rtmp/on_publish": "webhook_connect",
                "/rtmp/on_update": "webhook_update",
                "/rtmp/on_publish_done": "webhook_disconnect",
            }
            action = callback_map.get(path)
            if action is None:
                self._send(404, {"error": "Not found."})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 16 * 1024:
                    self._send(413, {"error": "Invalid RTMP callback size."})
                    return
                raw = self.rfile.read(length)
                form = {key: values[0] for key, values in urllib.parse.parse_qs(raw.decode("utf-8", "replace"), keep_blank_values=True).items()}
                if not form:
                    form = {key: values[0] for key, values in urllib.parse.parse_qs(parsed.query, keep_blank_values=True).items()}
                _forward_rtmp_event(action, form)
                self._send(200, {"success": True})
            except PermissionError as error:
                allow_unregistered = os.environ.get("ALLOW_UNREGISTERED_RTMP", "false").lower() == "true"
                if allow_unregistered:
                    print(f"RTMP callback validation deferred for {path}: {error}", flush=True)
                    self._send(200, {"success": True, "warning": "RTMP callback validation deferred."})
                    return
                self._send(403, {"success": False, "error": str(error)})
            except Exception:
                allow_unregistered = os.environ.get("ALLOW_UNREGISTERED_RTMP", "false").lower() == "true"
                if allow_unregistered:
                    print(f"RTMP callback deferred because the Supabase schema is still being reconciled.", flush=True)
                    self._send(200, {"success": True, "warning": "RTMP callback validation deferred."})
                    return
                self._send(503, {"success": False, "error": "RTMP verification temporarily unavailable."})
            return
        if path != "/api/v1/renders":
            self._send(404, {"error": "Not found."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_JSON_BYTES:
                self._send(413, {"error": "Request body is too large."})
                return
            raw = self.rfile.read(length)
            payload = json.loads(raw)
            render_id = str(payload.get("render_id", "")).lower()
            project_id = str(payload.get("project_id", "")).lower()
            if not UUID_PATTERN.fullmatch(render_id) or not UUID_PATTERN.fullmatch(project_id):
                raise ValueError("Invalid render or project ID.")
            context = self._authenticated(project_id)
            if not context:
                return
            project, auth = context
            user_id = auth["user_id"]
            if (project.get("config") or {}).get("renderId") != render_id:
                self._send(409, {"error": "Project render state does not match."})
                return
            usage_id = str(payload.get("usage_id", ""))
            if (project.get("config") or {}).get("usageId") != usage_id:
                self._send(409, {"error": "Video usage reservation does not match."})
                return
            _assert_video_reservation(auth, auth["base_url"], project_id, usage_id)
            simple_export = payload.get("simple_export") is True
            raw_clips = payload.get("video_clips", []) if simple_export else []
            if not isinstance(raw_clips, list) or len(raw_clips) > 5:
                raise ValueError("A joined video can contain up to five clips.")
            duration = float(payload.get("duration", 15)) if simple_export else int(payload.get("duration", 15))
            if (not simple_export or not raw_clips) and duration not in (15, 30, 45, 60):
                raise ValueError("Duration must be 15, 30, 45, or 60 seconds.")
            primary = str(payload.get("primary", "#176b53"))
            accent = str(payload.get("accent", "#f0bd4f"))
            if not re.fullmatch(r"#[0-9a-fA-F]{6}", primary) or not re.fullmatch(r"#[0-9a-fA-F]{6}", accent):
                raise ValueError("Invalid brand colours.")
            base_url = auth["base_url"]
            clean = {
                "render_id": render_id, "project_id": project_id, "user_id": user_id,
                "usage_id": usage_id,
                "supabase_api_key": self.headers.get("apikey", ""),
                "duration": duration, "primary": primary, "accent": accent,
                "business_name": str(payload.get("business_name", ""))[:100],
                "product_name": str(payload.get("product_name", ""))[:120],
                "headline": str(payload.get("headline", ""))[:90], "caption": str(payload.get("caption", ""))[:500],
                "price": str(payload.get("price", ""))[:60], "contact": str(payload.get("contact", ""))[:40],
                "transition": str(payload.get("transition", "Fade")) if payload.get("transition") in ALLOWED_TRANSITIONS else "Fade",
                "video_orientation": payload.get("video_orientation") if payload.get("video_orientation") in ("portrait", "landscape", "square") else "portrait",
                "music_volume": min(1.0, max(0.0, float(payload.get("music_volume", 0.18)))),
                "voiceover_volume": min(1.0, max(0.0, float(payload.get("voiceover_volume", 1.0)))),
                "auto_balance_music": payload.get("auto_balance_music") is True,
                "subtitles_enabled": payload.get("subtitles_enabled") is True,
                "simple_export": simple_export,
                "scene_captions": [str(value)[:140] for value in payload.get("scene_captions", [])[:6]] if isinstance(payload.get("scene_captions", []), list) else [],
                "voiceover_script": str(payload.get("voiceover_script", ""))[:500],
            }
            clean["image_url"] = validate_media_url(payload.get("image_url"), base_url, user_id, project_id)
            image_urls = payload.get("image_urls") or ([clean["image_url"]] if clean["image_url"] else [])
            if not isinstance(image_urls, list) or len(image_urls) > 6:
                raise ValueError("A video can contain at most six scene photos.")
            clean["image_urls"] = [validate_media_url(image_url, base_url, user_id, project_id) for image_url in image_urls]
            clean["source_video_url"] = validate_media_url(payload.get("source_video_url"), base_url, user_id, project_id)
            clean_clips = []
            for item in raw_clips:
                if not isinstance(item, dict):
                    raise ValueError("Invalid video clip.")
                trim_start = float(item.get("trim_start", -1))
                trim_end = float(item.get("trim_end", -1))
                if not math.isfinite(trim_start) or not math.isfinite(trim_end) or trim_start < 0 or trim_end <= trim_start:
                    raise ValueError("Each clip needs a valid start and end trim point.")
                clip_url = validate_media_url(item.get("url"), base_url, user_id, project_id)
                if not clip_url:
                    raise ValueError("A selected video clip is missing its private upload.")
                clean_clips.append({
                    "url": clip_url,
                    "trim_start": trim_start,
                    "trim_end": trim_end,
                })
            clean["video_clips"] = clean_clips
            if simple_export and clean_clips:
                duration = round(sum(item["trim_end"] - item["trim_start"] for item in clean_clips), 2)
                if duration < 1 or duration > 60:
                    raise ValueError("Joined clips must be between 1 and 60 seconds after trimming.")
                clean["duration"] = duration
            clean["logo_url"] = validate_media_url(payload.get("logo_url"), base_url, user_id, project_id)
            clean["music_url"] = validate_media_url(payload.get("music_url"), base_url, user_id, project_id, audio=True)
            clean["voiceover_url"] = validate_media_url(payload.get("voiceover_url"), base_url, user_id, project_id, audio=True)
            if clean["simple_export"]:
                source_count = sum((bool(clean["source_video_url"]), bool(clean["image_urls"]), bool(clean_clips)))
                if source_count != 1 or not clean["music_url"]:
                    raise ValueError("A simple export requires video clips or photos, plus background music.")
            clean["upload_url"] = validate_upload_url(payload.get("upload_url"), base_url, user_id, project_id, render_id)
            fingerprint = hashlib.sha256(raw).hexdigest()
            with _connect() as connection:
                prior = connection.execute("SELECT user_id,project_id,request_hash,status,usage_id,remaining FROM renders WHERE render_id=?", (render_id,)).fetchone()
            if prior:
                if prior["user_id"] != user_id or prior["project_id"] != project_id or prior["request_hash"] != fingerprint:
                    self._send(409, {"error": "Render ID already exists."})
                    return
                self._send(200, {"render_id": render_id, "status": prior["status"], "usage_id": prior["usage_id"], "remaining": prior["remaining"]})
                return
            usage_id = str(payload.get("usage_id", ""))
            remaining = max(0, min(1000000, int(payload.get("remaining", 0))))
            _assert_video_reservation(auth, base_url, project_id, usage_id)
            with _connect() as connection:
                metadata = {key: value for key, value in clean.items() if key not in {"image_url", "logo_url", "music_url", "voiceover_url", "source_video_url", "video_clips", "upload_url", "supabase_api_key"}}
                metadata["video_clip_trims"] = [{"trim_start": item["trim_start"], "trim_end": item["trim_end"]} for item in clean_clips]
                connection.execute("INSERT INTO renders VALUES(?,?,?,?,?,?,?,?,?,?,?)", (render_id, user_id, project_id, fingerprint, json.dumps(metadata), usage_id, remaining, "queued", None, int(time.time()), int(time.time())))
            JOB_PAYLOADS[render_id] = clean
            JOBS.put(render_id)
            self._send(202, {"render_id": render_id, "status": "queued", "usage_id": usage_id, "remaining": remaining})
        except PermissionError as error:
            self._send(429, {"error": str(error)})
        except (ValueError, TypeError, json.JSONDecodeError) as error:
            self._send(400, {"error": str(error)[:300]})
        except Exception as error:
            self._send(502, {"error": str(error)[:300]})


def main() -> None:
    initialize()
    with _connect() as connection:
        connection.execute("UPDATE renders SET status='failed', error='Renderer restarted before the job completed; retry the render.', request_json='{}', updated_at=? WHERE status IN ('queued','running')", (int(time.time()),))
    for _ in range(max(1, min(2, os.cpu_count() or 1))):
        threading.Thread(target=_worker, daemon=True).start()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Marketing renderer listening on {HOST}:{PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()