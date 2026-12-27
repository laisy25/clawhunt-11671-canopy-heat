#!/usr/bin/env python3
"""Independent arithmetic oracle for the heat-equity task.

This module reads only input/heat_data.json and recomputes every number that
the browser displays.  It deliberately does not import reference/app.js or the
generator, so a UI bug cannot hide behind the same implementation.
"""

from __future__ import annotations

import json
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "input" / "heat_data.json"


def load_data() -> dict:
    return json.loads(DATA_PATH.read_text(encoding="utf-8"))


def q(value: float, places: int) -> Decimal:
    return Decimal(str(value)).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)


def disp(value: float, places: int) -> str:
    return f"{q(value, places):.{places}f}"


def total_population(data: dict) -> int:
    return sum(n["population"] for n in data["neighbourhoods"])


def priority(score: float, data: dict) -> bool:
    return score >= data["meta"]["priority_threshold"]


def rank_order(data: dict, year_index: int) -> list[dict]:
    return sorted(
        data["neighbourhoods"],
        key=lambda n: (-n["priority_score"][year_index], n["id"]),
    )


def yearly_stats(data: dict) -> list[dict]:
    meta = data["meta"]
    rows = data["neighbourhoods"]
    total = total_population(data)
    out = []
    for i, year in enumerate(meta["years"]):
        order = rank_order(data, i)
        exposed = [n for n in rows if n["night_heat"][i] >= meta["exposure_heat_threshold_c"]]
        exposed_pop = sum(n["population"] for n in exposed)
        out.append({
            "year": year,
            "index": i,
            "rank": {n["id"]: pos for pos, n in enumerate(order)},
            "order_ids": [n["id"] for n in order],
            "avg_canopy": sum(n["canopy"][i] for n in rows) / len(rows),
            "avg_heat": sum(n["night_heat"][i] for n in rows) / len(rows),
            "priority_count": sum(1 for n in rows if priority(n["priority_score"][i], data)),
            "exposed_pop": exposed_pop,
            "exposed_share": exposed_pop / total * 100,
            "total_pop": total,
        })
    return out


def scenario(data: dict, gain: float) -> dict:
    meta = data["meta"]
    rows = data["neighbourhoods"]
    last = len(meta["years"]) - 1
    horizon = meta["projection_horizon_years"]
    added = gain * horizon
    projected = []
    for n in rows:
        canopy = n["canopy"][last] + added
        heat = max(
            0.1,
            n["night_heat"][last]
            - added * meta["canopy_heat_coefficient_c_per_pp"]
            + horizon * meta["annual_warming_c"],
        )
        score = heat * (0.6 + n["vulnerability"] / 100)
        projected.append({
            "id": n["id"],
            "population": n["population"],
            "canopy": canopy,
            "heat": heat,
            "score": score,
        })
    total = total_population(data)
    exposed_pop = sum(
        n["population"] for n in projected
        if n["heat"] >= meta["exposure_heat_threshold_c"]
    )
    mean = sum(n["canopy"] for n in projected) / len(projected)
    return {
        "gain": gain,
        "mean_canopy": mean,
        "gap": meta["target_canopy_pct"] - mean,
        "below_target": sum(1 for n in projected if n["canopy"] < meta["target_canopy_pct"]),
        "priority_count": sum(1 for n in projected if n["score"] >= meta["priority_threshold"]),
        "exposed_pop": exposed_pop,
        "exposed_share": exposed_pop / total * 100,
    }


def report() -> str:
    data = load_data()
    meta = data["meta"]
    rows = data["neighbourhoods"]
    total = total_population(data)
    lines = [f"total_population={total}"]
    lines.append("year avg_canopy avg_heat priority exposed_pop exposed_share")
    for s in yearly_stats(data):
        lines.append(
            f"{s['year']} {disp(s['avg_canopy'], 1)} {disp(s['avg_heat'], 2)} "
            f"{s['priority_count']} {s['exposed_pop']} {disp(s['exposed_share'], 1)}%"
        )
    lines.append("")
    lines.append("year top3")
    for s in yearly_stats(data):
        top = " ".join(
            f"{n['id']}:{disp(n['priority_score'][s['index']], 2)}"
            for n in rank_order(data, s["index"])[:3]
        )
        lines.append(f"{s['year']} {top}")
    lines.append("")
    lines.append("id name canopy_2020 heat_2020 score_2020 canopy_2025 heat_2025 score_2025 priority_2025")
    for n in rows:
        lines.append(
            f"{n['id']} {n['name']} {disp(n['canopy'][0], 1)} {disp(n['night_heat'][0], 1)} "
            f"{disp(n['priority_score'][0], 2)} {disp(n['canopy'][-1], 1)} "
            f"{disp(n['night_heat'][-1], 1)} {disp(n['priority_score'][-1], 2)} "
            f"{'yes' if priority(n['priority_score'][-1], data) else 'no'}"
        )
    lines.append("")
    lines.append("gain mean_canopy below target priority exposed_share")
    for gain in (0.2, 0.4, 0.6, 0.8, 1.0):
        s = scenario(data, gain)
        lines.append(
            f"{gain:.2f} {disp(s['mean_canopy'], 1)} {s['below_target']} "
            f"{s['priority_count']} {disp(s['exposed_share'], 1)}%"
        )
    lines.append("")
    lines.append(f"target_canopy={meta['target_canopy_pct']} priority_threshold={meta['priority_threshold']}")
    lines.append(f"exposure_threshold={meta['exposure_heat_threshold_c']} coeff={meta['canopy_heat_coefficient_c_per_pp']}")
    return "\n".join(lines)


if __name__ == "__main__":
    print(report())
