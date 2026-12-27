#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Fingerprint this task package and compare it with another same-shape package.

Usage:
    python identify.py                # print fingerprints
    python identify.py ../other-pkg   # compare brief + input/heat_data.json
"""

from __future__ import annotations

import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = {
    "brief": "brief.md",
    "data": "input/heat_data.json",
}


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read(path: Path) -> bytes:
    return path.read_bytes()


def key_hash(brief: bytes, data: bytes) -> str:
    return sha(brief + b"\n--CLAWHUNT-11671-HEAT-DATA--\n" + data)


def main(argv: list[str]) -> int:
    brief = read(ROOT / FILES["brief"])
    data = read(ROOT / FILES["data"])
    print("current:")
    print(f"brief  {sha(brief)}  {FILES['brief']}")
    print(f"data   {sha(data)}  {FILES['data']}")
    print(f"key    {key_hash(brief, data)}  (brief + data, domain-separated)")

    if len(argv) < 2:
        return 0

    other = Path(argv[1]).resolve()
    if not other.is_dir():
        print(f"error: not a directory: {other}", file=sys.stderr)
        return 2

    print(f"compare: {other}")
    matches = []
    for label, rel in FILES.items():
        path = other / rel
        if not path.is_file():
            print(f"{label:6} missing  {rel}")
            continue
        same = read(path) == (brief if label == "brief" else data)
        print(f"{label:6} {'SAME' if same else 'different'}  {sha(read(path))}")
        if same:
            matches.append(rel)

    if matches:
        print("MATCH: identical source files found: " + ", ".join(matches))
        return 1
    print("original files have no identical fingerprint; semantic similarity still needs manual review.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
