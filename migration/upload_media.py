#!/usr/bin/env python3
"""Upload every image referenced by the Hextra content to the emdash Media Library.

Usage:
    EMDASH_URL=http://localhost:4321 EMDASH_TOKEN=... python3 migration/upload_media.py

Writes migration/media-manifest.json mapping each image's path (relative to
content/) to the media item emdash returned. Re-running skips images already in
the manifest, and emdash itself deduplicates identical bytes.
"""
import json
import mimetypes
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
MANIFEST = Path(__file__).resolve().parent / "media-manifest.json"

# Hugo-shortcode demo pages that are not migrated.
SKIP = {"docs/gridjs-tables.md", "docs/decision-tree.md"}

IMG_RE = re.compile(r"!\[([^\]]*)\]\(([^)\s]+\.(?:png|jpe?g|gif|webp|svg))\)", re.I)
FEATURED_RE = re.compile(r"^featuredImage:[ \t]*\"?([^\"\n]+?)\"?[ \t]*$", re.M)


def referenced_images():
    """Yield (path relative to content/, alt) for every local image reference."""
    seen = {}
    for md in sorted(CONTENT.rglob("*.md")):
        rel = md.relative_to(CONTENT).as_posix()
        if rel in SKIP:
            continue
        text = md.read_text(encoding="utf-8")
        refs = [(m.group(2), m.group(1)) for m in IMG_RE.finditer(text)]
        refs += [(m.group(1), "") for m in FEATURED_RE.finditer(text)]
        for src, alt in refs:
            if src.startswith(("http://", "https://", "/")):
                continue
            path = (md.parent / src).resolve()
            if not path.exists() and (md.parent / Path(src).name).exists():
                path = (md.parent / Path(src).name).resolve()
            key = path.relative_to(CONTENT).as_posix()
            if not path.exists():
                print(f"  missing: {key} (referenced from {rel})", file=sys.stderr)
                continue
            alt = alt.strip().strip('"')
            if alt.lower() in ("", "undefined") or alt == path.stem:
                alt = ""
            if key not in seen or (alt and not seen[key]):
                seen[key] = alt
    return seen


def image_info(path):
    """Return (width, height, thumbnail_png_bytes) using macOS sips."""
    out = subprocess.run(
        ["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout
    width = int(re.search(r"pixelWidth: (\d+)", out).group(1))
    height = int(re.search(r"pixelHeight: (\d+)", out).group(1))
    with tempfile.TemporaryDirectory() as tmp:
        thumb = Path(tmp) / "thumb.png"
        subprocess.run(
            ["sips", "-s", "format", "png", "-Z", "64", str(path), "--out", str(thumb)],
            capture_output=True, check=True,
        )
        return width, height, thumb.read_bytes()


def form_field(boundary, name, value):
    return f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()


def form_file(boundary, name, filename, mime, data):
    head = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; '
        f'filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n'
    ).encode()
    return head + data + b"\r\n"


def upload(base, token, path, alt):
    boundary = uuid.uuid4().hex
    mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    parts = []
    if alt:
        parts.append(form_field(boundary, "alt", alt))
    if mime.startswith("image/"):
        # Sending dimensions and a small thumbnail lets emdash build the
        # placeholder without decoding the full original, which is what pushes
        # the Worker past its CPU/memory limits (error 1102).
        width, height, thumb = image_info(path)
        parts.append(form_field(boundary, "width", width))
        parts.append(form_field(boundary, "height", height))
        parts.append(form_file(boundary, "thumbnail", "thumbnail.png", "image/png", thumb))
    parts.append(form_file(boundary, "file", path.name, mime, path.read_bytes()))
    parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(parts)

    for attempt in range(1, 5):
        req = urllib.request.Request(
            f"{base}/_emdash/api/media",
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                # Cloudflare rejects urllib's default "Python-urllib/x.y" agent (error 1010).
                "User-Agent": os.environ.get("EMDASH_USER_AGENT", "emdash-media-migration/1.0"),
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req) as resp:
                return json.load(resp)
        except urllib.error.HTTPError as e:
            if e.code in (429, 502, 503, 504) and attempt < 4:
                wait = 5 * attempt
                print(f"  retry {path.name}: HTTP {e.code}, waiting {wait}s", file=sys.stderr)
                time.sleep(wait)
                continue
            raise


def main():
    base = os.environ.get("EMDASH_URL", "").rstrip("/")
    token = os.environ.get("EMDASH_TOKEN", "")
    if not base or not token:
        sys.exit("Set EMDASH_URL and EMDASH_TOKEN first.")

    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    images = referenced_images()
    print(f"{len(images)} referenced images, {len(manifest)} already uploaded")

    failures = 0
    for key, alt in images.items():
        if key in manifest:
            continue
        try:
            body = upload(base, token, CONTENT / key, alt)
        except urllib.error.HTTPError as e:
            failures += 1
            print(f"  FAILED {key}: HTTP {e.code} {e.read()[:300]!r}", file=sys.stderr)
            continue
        time.sleep(float(os.environ.get("EMDASH_UPLOAD_DELAY", "1")))
        data = body.get("data", body)
        item = data.get("item", data)
        manifest[key] = item
        MANIFEST.write_text(json.dumps(manifest, indent=2))
        print(f"  ok {key} -> {item.get('id')}{' (dedup)' if data.get('deduplicated') else ''}")

    print(f"done: {len(manifest)} in manifest, {failures} failed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
