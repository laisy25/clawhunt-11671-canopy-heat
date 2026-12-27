#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate the synthetic heat-equity dataset and the browser copy.

Only the Python standard library is used.  The generator is the single source
of truth: rerunning it must produce byte-identical JSON and app data.
"""

from __future__ import annotations

import json
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

ROOT = Path(__file__).resolve().parent
YEARS = list(range(2020, 2026))
TARGET_CANOPY = 30.0
PRIORITY_THRESHOLD = 6.8
EXPOSURE_HEAT = 4.0
CANOPY_HEAT_COEFF = 0.22
ANNUAL_WARMING = 0.05

# Final (2025) canopy is given; annual deltas define the six-year path.  The
# 2024 dip in N05 is deliberate: a storm damages one neighbourhood's canopy.
NEIGHBOURHOODS = [
    {
        "id": "N01", "name": "河湾里", "population": 28400, "vulnerability": 28,
        "deltas": [0.4, 0.5, 0.6, 0.5, 0.6], "canopy_2025": 36.4,
    },
    {
        "id": "N02", "name": "老城厢", "population": 46800, "vulnerability": 86,
        "deltas": [0.3, 0.4, 0.5, 0.7, 0.8], "canopy_2025": 16.8,
    },
    {
        "id": "N03", "name": "纺织新村", "population": 39200, "vulnerability": 79,
        "deltas": [0.1, 0.3, 0.4, 0.2, 0.2], "canopy_2025": 17.9,
    },
    {
        "id": "N04", "name": "学府街", "population": 33600, "vulnerability": 42,
        "deltas": [0.5, 0.6, 0.8, 0.8, 0.8], "canopy_2025": 27.5,
    },
    {
        "id": "N05", "name": "港区宿舍", "population": 41500, "vulnerability": 68,
        "deltas": [0.3, 0.3, 0.2, -0.6, 0.6], "canopy_2025": 11.7,
    },
    {
        "id": "N06", "name": "梧桐里", "population": 26900, "vulnerability": 31,
        "deltas": [0.2, 0.1, 0.2, 0.2, 0.2], "canopy_2025": 39.1,
    },
    {
        "id": "N07", "name": "石桥坡", "population": 30200, "vulnerability": 55,
        "deltas": [0.3, 0.4, 0.5, 0.5, 0.7], "canopy_2025": 23.8,
    },
    {
        "id": "N08", "name": "新港北", "population": 36700, "vulnerability": 38,
        "deltas": [0.6, 0.5, 0.6, 0.5, 0.6], "canopy_2025": 29.4,
    },
    {
        "id": "N09", "name": "菜场口", "population": 44300, "vulnerability": 73,
        "deltas": [0.1, 0.2, 0.2, 0.2, 0.2], "canopy_2025": 14.1,
    },
    {
        "id": "N10", "name": "镜湖苑", "population": 22800, "vulnerability": 24,
        "deltas": [0.3, 0.4, 0.4, 0.4, 0.4], "canopy_2025": 42.0,
    },
    {
        "id": "N11", "name": "铁路南", "population": 48600, "vulnerability": 82,
        "deltas": [0.4, 0.2, 0.3, 0.2, 0.3], "canopy_2025": 11.2,
    },
    {
        "id": "N12", "name": "云栖谷", "population": 18900, "vulnerability": 35,
        "deltas": [0.2, 0.2, 0.3, 0.3, 0.3], "canopy_2025": 46.8,
    },
]

# Heat in 2025, measured as nighttime heat-island intensity above a rural
# reference.  The earlier years are derived from canopy and a warming trend.
HEAT_2025 = [3.0, 5.4, 5.0, 3.7, 4.9, 2.8, 4.1, 3.9, 4.8, 2.5, 5.2, 2.3]

# Synthetic teaching elasticity, not an empirical estimate.
# canopy_t = canopy_2025 - sum(deltas after year t); heat_t = heat_2025
#   + (canopy_2025 - canopy_t) * COEFF + (2025 - t) * WARMING
# Rounded to one decimal after each derivation.


def q1(value: float) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def q2(value: float) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def build_payload() -> dict:
    rows = []
    for idx, raw in enumerate(NEIGHBOURHOODS):
        deltas = raw["deltas"]
        assert len(deltas) == len(YEARS) - 1
        # Walk from 2025 backwards.
        canopy = [None] * len(YEARS)
        canopy[-1] = q1(raw["canopy_2025"])
        for back in range(len(YEARS) - 2, -1, -1):
            canopy[back] = q1(canopy[back + 1] - deltas[back])
        heat = []
        for i, year in enumerate(YEARS):
            value = HEAT_2025[idx] + (canopy[-1] - canopy[i]) * CANOPY_HEAT_COEFF
            value += (YEARS[-1] - year) * ANNUAL_WARMING
            heat.append(q1(value))
        scores = [q2(heat[i] * (0.6 + raw["vulnerability"] / 100.0)) for i in range(len(YEARS))]
        rows.append({
            "id": raw["id"],
            "name": raw["name"],
            "population": raw["population"],
            "vulnerability": raw["vulnerability"],
            "canopy": canopy,
            "night_heat": heat,
            "priority_score": scores,
        })

    return {
        "meta": {
            "title": "树荫之下：临川市树冠与夜间热岛",
            "city": "临川市",
            "years": YEARS,
            "population_year": 2025,
            "target_canopy_pct": TARGET_CANOPY,
            "projection_year": 2030,
            "projection_horizon_years": 5,
            "priority_threshold": PRIORITY_THRESHOLD,
            "exposure_heat_threshold_c": EXPOSURE_HEAT,
            "canopy_heat_coefficient_c_per_pp": CANOPY_HEAT_COEFF,
            "annual_warming_c": ANNUAL_WARMING,
            "source_note": "虚构城市与合成数据；不是真实城市、真实测量或科学预测。",
        },
        "neighbourhoods": rows,
    }


def write_outputs(payload: dict) -> None:
    json_path = ROOT / "heat_data.json"
    with json_path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    js = (
        "/* Generated by input/generate.py. Do not edit by hand. */\n"
        "window.HEAT_DATA = "
        + json.dumps(payload, ensure_ascii=False, indent=2)
        + ";\n"
    )
    with (ROOT.parent / "reference" / "data.js").open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(js)


if __name__ == "__main__":
    write_outputs(build_payload())
    print("Wrote input/heat_data.json and reference/data.js")
