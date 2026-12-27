#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""File-level SHA-256 comparison between this package and other task packages.

Usage:
    python tests/cross_check.py ../other-a ../other-b
"""

from __future__ import annotations

import hashlib
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {".git", "__pycache__", ".pytest_cache", ".tmp", "node_modules", ".venv"}


def walk_files(base: Path) -> list[Path]:
    found = []
    for path in base.rglob("*"):
        if not path.is_file():
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        found.append(path)
    return sorted(found)


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def main(argv: list[str]) -> int:
    if len(argv) < 3:
        print("usage: python tests/cross_check.py <other-package> [<another> ...]", file=sys.stderr)
        return 2
    packages = [(ROOT, "self")] + [
        (Path(value).resolve(), f"other{i + 1}") for i, value in enumerate(argv[1:])
    ]
    hashes = defaultdict(list)
    for base, label in packages:
        if not base.is_dir():
            print(f"error: not a directory: {base}", file=sys.stderr)
            return 2
        files = walk_files(base)
        print(f"{label}: {len(files)} files")
        for path in files:
            rel = path.relative_to(base)
            hashes[digest(path)].append(f"{label}:{rel.as_posix()}")
    print()
    groups = [
        paths for paths in hashes.values()
        if len(paths) > 1 and any(item.startswith("self:") for item in paths)
    ]
    print(f"identical-hash groups involving this package: {len(groups)}")
    for paths in groups[:90]:
        print("  " + " == ".join(paths))
    if not groups:
        print("No file in this package is byte-identical to a file in the compared packages.")
    print("note: this finds exact duplicates only; rewritten prose, changed whitespace and semantic similarity need manual review.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
