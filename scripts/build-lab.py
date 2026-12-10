"""Refresh the v7.6 data embedded in public/laboratorio-historico, keeping the site's own page shells.

The payloads come from the TelemetryOne generator (F1/TelemetryOne); only the v7.6 dataset is rebuilt.
Run from F1, before build-history.py: .venv/Scripts/python.exe telemetry-1/scripts/build-lab.py
Then run node scripts/build-model-summaries.mjs (also part of npm run build) so the fichas pick up the new data.
"""
import argparse
import html
import json
from pathlib import Path
import re
import sys
import tempfile

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "TelemetryOne/src"))
from historical_xw.driver_profiles_v8 import write_driver_profiles_v8  # noqa: E402
from historical_xw.visualizer_v8 import build_visualizer_payload_v8  # noqa: E402

def read(path): return path.read_bytes().decode("utf-8").replace("\r\n", "\n")
def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.encode("utf-8"))
def dump(value): return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
def block(identity): return re.compile(rf'(<script id="{identity}" type="application/json">)(.*?)(</script>)', re.S)
def swap(page, identity, payload):
    result, count = block(identity).subn(lambda m: m[1] + payload.replace("</", "<\\/") + m[3], page)
    assert count == 1, f"{identity}: {count} data blocks"
    return result

def build_b8(model, lab, output):
    history = pd.read_parquet(model / "driver_rating_history_retrospective_b8.parquet")
    ranking = pd.read_parquet(model / "driver_ranking_retrospective_b8.parquet")
    previous = json.loads(read(lab / "data/datasets/era_balance_b8.json"))["meta"]
    payload = build_visualizer_payload_v8(history, ranking, source_label=previous["model"])
    payload["meta"].update(datasetId="era_balance_b8", sourceFiles=previous["sourceFiles"])
    write(output / "data/datasets/era_balance_b8.json", dump(payload))
    print(dump(payload["meta"]))

def build(model, lab, output, f1db):
    history = pd.read_parquet(model / "driver_rating_history_retrospective_v7_6.parquet")
    ranking = pd.read_parquet(model / "driver_ranking_retrospective_v7_6.parquet")
    page = read(lab / "index.html")
    previous = json.loads(block("visualizer-data").search(page)[2])["meta"]
    payload = build_visualizer_payload_v8(history, ranking, source_label=previous["model"])
    payload["meta"].update(datasetId="v7_6", sourceFiles=previous["sourceFiles"])
    write(output / "data/datasets/v7_6.json", dump(payload))
    write(output / "index.html", swap(page, "visualizer-data", dump(payload)))
    # New drivers borrow the shell of an existing profile page.
    template = read(lab / "drivers/alonso/index.html")
    with tempfile.TemporaryDirectory() as folder:
        generated = Path(folder); (generated / "data").mkdir()
        count = write_driver_profiles_v8(history, ranking, generated, f1db)
        for path in sorted((generated / "drivers").glob("*/index.html")):
            profile = block("profile").search(read(path))[2]
            current = lab / "drivers" / path.parent.name / "index.html"
            name = html.escape(json.loads(profile)["name"])
            shell = read(current) if current.exists() else template.replace("Fernando Alonso", name)
            write(output / "drivers" / path.parent.name / "index.html", swap(shell, "profile", profile))
        write(output / "data/driver-profiles.json", read(generated / "data/driver-profiles.json"))
    print(dump(payload["meta"]), f"{count} driver profiles")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    lab = ROOT / "telemetry-1/public/laboratorio-historico"
    parser.add_argument("--dataset", choices=["v7_6", "era_balance_b8"], default="v7_6")
    parser.add_argument("--model", type=Path)
    parser.add_argument("--lab", type=Path, default=lab)
    parser.add_argument("--output", type=Path, default=lab)
    parser.add_argument("--f1db", type=Path, default=ROOT / "data/cache/f1db/src/data")
    args = parser.parse_args()
    if args.dataset == "era_balance_b8":
        build_b8(args.model or ROOT / "data/outputs/era_balance_b8", args.lab, args.output)
    else:
        build(args.model or ROOT / "data/outputs/rookie_backcast_v7_6", args.lab, args.output, args.f1db)
