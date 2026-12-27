#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Render the reference at 2025 and write the evidence screenshots.

Requires Playwright + Chromium.  Uses an offline browser context.
"""

from __future__ import annotations

from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = (ROOT / "reference" / "index.html").as_uri()
OUT = ROOT / "evidence"


def main() -> None:
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()

        wide = browser.new_context(
            viewport={"width": 1440, "height": 960},
            reduced_motion="reduce",
            offline=True,
        )
        page = wide.new_page()
        page.goto(URL, wait_until="load")
        page.wait_for_timeout(260)
        page.screenshot(path=str(OUT / "wide.png"), full_page=True)
        page.locator("#scatter-card").screenshot(path=str(OUT / "scatter-zoom.png"))
        page.locator("#detail-card").screenshot(path=str(OUT / "detail-zoom.png"))

        # Use a fresh page for the 2020 frame: Chromium's full-page capture can
        # composite a fixed layer oddly after element screenshots; this avoids
        # that capture-only artifact.
        page2020 = wide.new_page()
        page2020.goto(URL, wait_until="load")
        page2020.wait_for_timeout(220)
        page2020.locator('button.year-btn[data-year="2020"]').click()
        page2020.wait_for_timeout(150)
        page2020.screenshot(path=str(OUT / "wide-2020.png"), full_page=True)
        page2020.close()
        wide.close()

        mobile = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            reduced_motion="reduce",
            offline=True,
        )
        page = mobile.new_page()
        page.goto(URL, wait_until="load")
        page.wait_for_timeout(260)
        page.screenshot(path=str(OUT / "mobile.png"), full_page=True)
        mobile.close()

        browser.close()

    for name in ("wide.png", "mobile.png", "wide-2020.png", "scatter-zoom.png", "detail-zoom.png"):
        print(name, (OUT / name).stat().st_size, "bytes")


if __name__ == "__main__":
    main()
