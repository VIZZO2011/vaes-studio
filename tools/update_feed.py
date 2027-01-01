#!/usr/bin/env python3
"""Update VAES Studio's automatic update manifest after extension changes."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path


VERSION_FILE = Path("version.json")
UPDATEABLE_PREFIXES = ("CSXS/", "img/", "presets/", "fonts/", "css/", "styles/", "js/", "jsx/", "py/")
UPDATEABLE_ROOT_FILES = {"index.html"}
SAFE_PATH = re.compile(r"[\w .\-/]+\Z")


def publishable(path: str) -> bool:
    path = path.replace("\\", "/")
    if not path or path.startswith("/") or ".." in path or not SAFE_PATH.fullmatch(path):
        return False
    if path in {"version.json", "jsx/update_stamp.txt"} or path.startswith("tracker/"):
        return False
    return path in UPDATEABLE_ROOT_FILES or path.startswith(UPDATEABLE_PREFIXES)


def changed_paths(before: str, after: str) -> set[str]:
    if not before or set(before) == {"0"}:
        result = subprocess.run(
            ["git", "ls-files", "-z"], check=True, capture_output=True
        ).stdout.decode("utf-8", "surrogateescape")
    else:
        result = subprocess.run(
            [
                "git",
                "diff",
                "--name-only",
                "-z",
                "--diff-filter=ACMRTUXB",
                f"{before}..{after}",
            ],
            check=True,
            capture_output=True,
        ).stdout.decode("utf-8", "surrogateescape")
    return {item.replace("\\", "/") for item in result.split("\0") if item}


def next_patch(version: str) -> str:
    parts = version.split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        raise ValueError(f"Unsupported version format: {version}")
    major, minor, patch = map(int, parts)
    return f"{major}.{minor}.{patch + 1}"


def version_tuple(version: str) -> tuple[int, int, int]:
    parts = version.split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        raise ValueError(f"Unsupported version format: {version}")
    return tuple(map(int, parts))


def previous_feed_version(before: str, fallback: str) -> str:
    if not before or set(before) == {"0"}:
        return fallback
    try:
        raw = subprocess.run(
            ["git", "show", f"{before}:version.json"],
            check=True,
            capture_output=True,
            text=True,
        ).stdout
        return str(json.loads(raw)["version"])
    except (subprocess.CalledProcessError, KeyError, json.JSONDecodeError):
        return fallback


def next_release_version(current: str, previous: str) -> str:
    if version_tuple(current) > version_tuple(previous):
        return current
    manifest = Path("CSXS/manifest.xml")
    if manifest.is_file():
        text = manifest.read_text(encoding="utf-8")
        match = re.search(r'ExtensionBundleVersion="(\d+\.\d+\.\d+)"', text)
        if match:
            candidate = match.group(1)
            if version_tuple(candidate) > version_tuple(current):
                return candidate
    return next_patch(current)


def main() -> int:
    if len(sys.argv) != 3:
        raise SystemExit("usage: update_feed.py BEFORE_SHA AFTER_SHA")

    before, after = sys.argv[1:]
    feed = json.loads(VERSION_FILE.read_text(encoding="utf-8"))
    previous = previous_feed_version(before, str(feed["version"]))
    changed = changed_paths(before, after)

    files = {
        path.replace("\\", "/")
        for path in feed.get("files", [])
        if publishable(path) and Path(path.replace("\\", "/")).is_file()
    }
    files.update(
        path for path in changed if publishable(path) and Path(path).is_file()
    )

    if not files:
        raise ValueError("No updateable extension files remain in the feed")
    if not any(publishable(path) for path in changed) and files == set(feed.get("files", [])):
        print("No extension files changed; update feed is unchanged.")
        return 0

    feed["version"] = next_release_version(str(feed["version"]), previous)
    feed["files"] = sorted(files)
    VERSION_FILE.write_text(
        json.dumps(feed, separators=(",", ":"), ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"Prepared VAES Studio v{feed['version']} with {len(files)} files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
