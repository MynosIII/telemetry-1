"""Build lib/live-model-baseline.json: where the live model starts every driver of the latest grid.

rating = last v7.6 retrospective rating; circuitEffects = latest v5 geometry effect per circuit.
Run from F1: .venv/Scripts/python.exe telemetry-1/scripts/build-live-baseline.py
"""
import argparse
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]

def build(outputs, target, driver_ids=None):
    source = outputs / "rookie_backcast_v7_6/driver_rating_history_retrospective_v7_6.parquet"
    circuits = outputs / "wikipedia_geometry_v5/driver_geometry_suitability_v5.csv"
    history = pd.read_parquet(source).sort_values(["season", "round"], kind="stable")
    effects = pd.read_csv(circuits).sort_values(["season", "round"], kind="stable")
    through = int(history["season"].max())
    if driver_ids is None:
        driver_ids = list(history[history["season"].eq(through)].sort_values("retrospective_rating", ascending=False)["driver_id"].unique())
    drivers = {}
    for driver_id in driver_ids:
        last = history[history["driver_id"].eq(driver_id)].iloc[-1]
        rows = effects[effects["driver_id"].eq(driver_id)].drop_duplicates("circuit_id", keep="last")
        drivers[driver_id] = {
            "name": last["driver"], "rating": round(float(last["retrospective_rating"]), 1), "lastSeason": int(last["season"]),
            "circuitEffects": {r.circuit_id: {"season": int(r.season), "effect": round(float(r.driver_geometry_effect), 6), "fitted": bool(r.driver_model_fitted)} for r in rows.itertuples()},
        }
    # Where each driver stood before the last modelled season, so the live model can replay that season
    # (season recap favourites) without counting its races twice. Rookies get the v7.5 annual anchor.
    before = history[history["season"].lt(through)]
    anchor = round(float(before[before["season"].eq(through - 1)].groupby("driver_id")["retrospective_rating"].last().median()), 1)
    prior = before.groupby("driver_id")["retrospective_rating"].last()
    season_start = {"season": through, "rookieAnchor": anchor, "ratings": {d: round(float(prior[d]), 1) if d in prior.index else anchor for d in drivers}}
    meta = {"model": "v7.6", "throughSeason": through, "historicalEvents": int(history.groupby(["season", "round"]).ngroups), "historicalObservations": len(history), "ratingSource": source.name, "circuitSource": circuits.name}
    target.write_bytes((json.dumps({"meta": meta, "drivers": drivers, "seasonStart": season_start}, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(json.dumps(meta), f"{len(drivers)} drivers")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--outputs", type=Path, default=ROOT / "data/outputs")
    parser.add_argument("--target", type=Path, default=ROOT / "telemetry-1/lib/live-model-baseline.json")
    parser.add_argument("--drivers", help="Comma-separated driver ids; default: everyone who raced in the last season")
    args = parser.parse_args()
    build(args.outputs, args.target, args.drivers.split(",") if args.drivers else None)
