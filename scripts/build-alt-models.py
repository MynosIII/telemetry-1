"""Build the two alternative ranking models shown in Ranking → "Análisis alternativos".

    python3 scripts/build-alt-models.py

Both models reuse the event list, drivers and observations of the v7.6 release
(public/laboratorio-historico/data/datasets/v7_6.json) and the race files of the
archive (public/history/races/<year>-<round>.json). Nothing comes from the PC
pipeline, so they can be rebuilt here after every Grand Prix once v7.6 and the
archive are refreshed.

position_only  Pairwise ELO on the classified finishing order only. No car,
               circuit, grid or reliability adjustment: drivers not classified
               (DNF, DSQ, DNS) are skipped for that race.
speed_only     Pairwise ELO on raw one-lap speed: each driver's best qualifying
               lap and fastest race lap, as a percentage gap to the quickest in
               that session. Race fastest laps exist from 1983 onward in the
               archive; before that only qualifying is used. No car adjustment.

The output has the same schema as v7_6.json, so the laboratorio page, its
rankings, records and number-one reigns work unchanged.
"""
from __future__ import annotations

import json
import math
import statistics
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAB = ROOT / "public/laboratorio-historico"
RACES = ROOT / "public/history/races"

START = 1500.0
K = 32.0  # per race in a 20-race season; shorter seasons get a larger step so every season moves ratings equally
SEASON_RACES = 20
SPEED_SCALE = 0.35  # % gap that turns a pairwise speed duel into a ~74/26 result
SPEED_CAP = 7.0  # gaps beyond 7 % are treated as a lap that says nothing (traffic, rain, no proper run)
FASTEST_LAP_MIN_SHARE = 0.25  # a race fastest lap counts only if the driver ran a quarter of the race
PRIME_WINDOW = 20


def dump(value) -> str:
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def lap_seconds(text):
    if not text or not isinstance(text, str):
        return None
    try:
        parts = text.strip().split(":")
        seconds = 0.0
        for part in parts:
            seconds = seconds * 60 + float(part)
        return seconds if seconds > 0 else None
    except ValueError:
        return None


def expected(a: float, b: float) -> float:
    return 1.0 / (1.0 + 10 ** ((b - a) / 400.0))


def win_probabilities(ratings: dict[str, float]) -> dict[str, float]:
    if not ratings:
        return {}
    top = max(ratings.values())
    weights = {key: 10 ** ((value - top) / 400.0) for key, value in ratings.items()}
    total = sum(weights.values())
    return {key: weight / total for key, weight in weights.items()}


def load_race(season: int, round_: int):
    path = RACES / f"{season}-{round_}.json"
    return json.loads(path.read_text("utf-8")) if path.exists() else None


def position_scores(race, participants):
    """Classified finishing order → pairwise scores."""
    order = {}
    for entry in race["sessions"]["race"]:
        driver = entry["driver"]["id"]
        if driver in participants and isinstance(entry.get("position"), int):
            order[driver] = min(order.get(driver, 99), entry["position"])
    drivers = sorted(order, key=order.get)
    return drivers, lambda a, b: 1.0 if order[a] < order[b] else 0.0 if order[a] > order[b] else 0.5


def speed_scores(race, participants):
    """Best qualifying lap and race fastest lap → % gap → pairwise margin-aware scores."""
    gaps = defaultdict(list)

    quali = {}
    for entry in race["sessions"].get("qualifying") or []:
        driver = entry["driver"]["id"]
        if driver not in participants:
            continue
        times = [lap_seconds(entry.get(key)) for key in ("time", "q1", "q2", "q3")]
        times = [value for value in times if value]
        if times:
            quali[driver] = min(times + ([quali[driver]] if driver in quali else []))
    if len(quali) >= 2:
        best = min(quali.values())
        for driver, value in quali.items():
            gap = (value / best - 1) * 100
            if gap <= SPEED_CAP:
                gaps[driver].append(gap)

    total_laps = max([entry.get("laps") or 0 for entry in race["sessions"]["race"]] + [0])
    laps_run = {entry["driver"]["id"]: entry.get("laps") or 0 for entry in race["sessions"]["race"]}
    fastest = {}
    for entry in race["sessions"].get("fastestLaps") or []:
        driver = entry["driver"]["id"]
        value = lap_seconds(entry.get("time"))
        if driver in participants and value and laps_run.get(driver, 0) >= FASTEST_LAP_MIN_SHARE * total_laps:
            fastest[driver] = min(value, fastest.get(driver, value))
    if len(fastest) >= 2:
        best = min(fastest.values())
        for driver, value in fastest.items():
            gap = (value / best - 1) * 100
            if gap <= SPEED_CAP:
                gaps[driver].append(gap)

    pace = {driver: sum(values) / len(values) for driver, values in gaps.items()}
    drivers = sorted(pace, key=pace.get)

    def score(a, b):
        return 1.0 / (1.0 + math.exp(-(pace[b] - pace[a]) / SPEED_SCALE))

    return drivers, score, pace


def car_index(base, races):
    """(event index, driver id) → car id, using the archive's per-driver car model."""
    cars = base["cars"]
    by_event_constructor = defaultdict(list)
    for car_id, car in cars.items():
        for point in car["points"]:
            by_event_constructor[(point[0], point[5])].append(car_id)
    lookup = {}
    for event, race, observations in races:
        if race is None:
            continue
        models = {row["driver"]["id"]: row for row in race.get("model") or []}
        for driver, point in observations.items():
            row = models.get(driver)
            candidates = by_event_constructor.get((event, point[7]), [])
            chosen = None
            if row:
                model = row.get("carModel")
                constructor = (row.get("constructor") or {}).get("id")
                for option in (model, f"{race['year']}:{model}", f"{race['year']}:constructor:{constructor}"):
                    if option in cars and option in candidates:
                        chosen = option
                        break
            if chosen is None and len(candidates) == 1:
                chosen = candidates[0]
            if chosen:
                lookup[(event, driver)] = chosen
    return lookup


def build(base, kind: str):
    events = base["events"]
    drivers_base = base["drivers"]

    observations = defaultdict(dict)  # event index → driver → v7.6 point
    for driver_id, driver in drivers_base.items():
        for point in driver["points"]:
            observations[point[0]][driver_id] = point

    races = []
    dates = {}
    for event in events:
        index = event["index"]
        sample = next(iter(observations[index].values()))
        race = load_race(sample[2], sample[3])
        races.append((index, race, observations[index]))
        dates[index] = race["date"] if race else None

    cars_for = car_index(base, races)
    season_size = defaultdict(int)
    for event in events:
        season_size[int(event["label"][:4])] += 1

    rating: dict[str, float] = {}
    history = defaultdict(list)  # driver → points
    stats = defaultdict(lambda: {"wins": 0, "expectedWins": 0.0, "residual": 0.0, "eligible": 0})
    car_points = defaultdict(list)
    event_medians = {}
    event_leaders = []
    observed_rows = 0

    for index, race, present in races:
        for driver in present:
            rating.setdefault(driver, START)
        if race is None:
            ranked, score = [], None
        elif kind == "position_only":
            ranked, score = position_scores(race, present)
        else:
            ranked, score, _ = speed_scores(race, present)

        before = {driver: rating[driver] for driver in present}
        delta = {driver: 0.0 for driver in present}
        observed = {}
        expect = {}
        if len(ranked) >= 2:
            n = len(ranked)
            for a in ranked:
                s_sum = 0.0
                e_sum = 0.0
                for b in ranked:
                    if a == b:
                        continue
                    s_sum += score(a, b)
                    e_sum += expected(before[a], before[b])
                observed[a] = s_sum / (n - 1)
                expect[a] = e_sum / (n - 1)
                step = K * SEASON_RACES / season_size[int(next(iter(present.values()))[2])]
                delta[a] = step * (s_sum - e_sum) / (n - 1)
            win_p = win_probabilities({driver: before[driver] for driver in ranked})
            winner = ranked[0]
            for driver in ranked:
                stats[driver]["eligible"] += 1
                stats[driver]["expectedWins"] += win_p[driver]
                stats[driver]["residual"] += observed[driver] - expect[driver]
            stats[winner]["wins"] += 1
            observed_rows += n

        for driver in present:
            rating[driver] = before[driver] + delta[driver]

        after = {driver: rating[driver] for driver in present}
        order = sorted(after, key=lambda d: -after[d])
        position = {driver: rank + 1 for rank, driver in enumerate(order)}
        event_medians[index] = statistics.median(after.values())
        event_leaders.append((index, order[0], after[order[0]]))
        win_after = win_probabilities(after)

        car_share = defaultdict(float)
        car_entries = defaultdict(list)
        for driver in present:
            car = cars_for.get((index, driver))
            if car:
                car_share[car] += win_after[driver]
                car_entries[car].append(driver)

        for driver, point in present.items():
            car = cars_for.get((index, driver))
            history[driver].append([
                index,
                round(after[driver], 2),
                point[2],
                point[3],
                point[4],
                position[driver],
                len(present),
                point[7],
                round(delta[driver], 2),
                round(observed[driver], 3) if driver in observed else None,
                round(expect[driver], 3) if driver in expect else None,
                round(car_share[car], 4) if car else None,
                point[12],
                point[13],
                point[14],
                point[15],
            ])

        for car, entrants in car_entries.items():
            finishes = [present[d][13] for d in entrants if present[d][13] is not None]
            sample = present[entrants[0]]
            car_points[car].append([
                index,
                round(car_share[car], 4),
                sample[2],
                sample[3],
                sample[4],
                base["cars"][car]["constructor"],
                base["cars"][car].get("modelEntityId") or car,
                len(entrants),
                min(finishes) if finishes else None,
                sample[15],
            ])

    # Driver summaries.
    drivers_out = {}
    for driver_id, source in drivers_base.items():
        points = history[driver_id]
        values = [point[1] for point in points]
        best = sorted(values, reverse=True)[:PRIME_WINDOW]
        window = min(PRIME_WINDOW, len(values))
        prime = max(sum(values[i:i + window]) / window for i in range(len(values) - window + 1))
        info = stats[driver_id]
        drivers_out[driver_id] = {
            "id": driver_id,
            "name": source["name"],
            "races": len(points),
            "debut": source["debut"],
            "lastSeason": source["lastSeason"],
            "careerRating": round(sum(best) / len(best), 1),
            "rank": None,
            "eligibleRaces": info["eligible"],
            "wins": info["wins"],
            "expectedWins": round(info["expectedWins"], 2),
            "winsAboveExpected": round(info["wins"] - info["expectedWins"], 2),
            "currentRating": round(values[-1], 1),
            "sustainedPrime": round(prime, 1),
            "peakRating": round(max(values), 1),
            "performanceAboveExpected": round(info["residual"], 2),
            "points": points,
        }
    ordered = sorted(drivers_out.values(), key=lambda d: -d["careerRating"])
    for rank, driver in enumerate(ordered, start=1):
        driver["rank"] = rank

    def stints(points):
        count, previous = 0, None
        for point in points:
            if previous is None or point[2] - previous > 1:
                count += 1
            previous = point[2]
        return count

    ranking_drivers = []
    for driver in drivers_out.values():
        points = driver["points"]
        peak = max(points, key=lambda point: point[1])
        area = sum(point[1] - event_medians[point[0]] for point in points)
        ranking_drivers.append({
            "id": driver["id"],
            "name": driver["name"],
            "peak": peak[1],
            "peakSeason": peak[2],
            "peakEvent": peak[4],
            "greatnessScore": round(area),
            "meanAdvantage": round(area / len(points), 1),
            "events": len(points),
            "debut": driver["debut"],
            "lastSeason": driver["lastSeason"],
            "rank": driver["rank"],
        })

    # Cars.
    cars_out = {}
    for car_id, source in base["cars"].items():
        points = car_points.get(car_id)
        if not points:
            continue
        peak = max(points, key=lambda point: point[1])
        total = sum(point[1] for point in points) * 100
        cars_out[car_id] = {
            **{key: source[key] for key in ("id", "name", "constructor", "model", "modelEntityId", "identity")},
            "events": len(points),
            "debut": points[0][2],
            "lastSeason": points[-1][2],
            "peak": round(peak[1] * 100, 2),
            "peakSeason": peak[2],
            "peakEvent": peak[4],
            "dominanceScore": round(total, 1),
            "averageStrength": round(total / len(points), 2),
            "points": points,
        }
    ranking_cars = [{key: value for key, value in car.items() if key != "points"} for car in cars_out.values()]

    # Number-one reigns: the highest-rated driver among those entered in each Grand Prix.
    reigns = []
    reign_count = defaultdict(int)
    for index, leader, value in event_leaders:
        point = next(p for p in history[leader] if p[0] == index)
        stamp = {"raceIndex": index, "season": point[2], "round": point[3], "event": point[4], "date": dates[index]}
        if reigns and reigns[-1]["driverId"] == leader:
            reign = reigns[-1]
            reign["end"] = stamp
            reign["consecutiveRaces"] += 1
            reign["peakElo"] = max(reign["peakElo"], round(value, 1))
        else:
            reign_count[leader] += 1
            reigns.append({
                "sequence": len(reigns) + 1,
                "driverId": leader,
                "driver": drivers_out[leader]["name"],
                "driverReign": reign_count[leader],
                "start": stamp,
                "end": dict(stamp),
                "consecutiveRaces": 1,
                "calendarDays": 0,
                "peakElo": round(value, 1),
                "current": False,
            })
    from datetime import date
    for reign in reigns:
        if reign["start"]["date"] and reign["end"]["date"]:
            reign["calendarDays"] = (date.fromisoformat(reign["end"]["date"]) - date.fromisoformat(reign["start"]["date"])).days
        else:
            reign["calendarDays"] = None
    if reigns:
        reigns[-1]["current"] = True

    # Records cards.
    def by(key, reverse=True, pool=None):
        pool = pool if pool is not None else list(drivers_out.values())
        return sorted(pool, key=lambda d: d[key], reverse=reverse)[0]

    prime = by("sustainedPrime")
    v76_prime = base["metrics"]["bestPrime"]
    curve = max(ranking_drivers, key=lambda d: d["greatnessScore"])
    regulars = [d for d in drivers_out.values() if d["races"] >= 10]
    low_career = by("careerRating", reverse=False, pool=regulars)
    low_current = by("currentRating", reverse=False, pool=regulars)
    worst = min(((d, p) for d in regulars for p in d["points"]), key=lambda item: item[1][1])
    rise = max(((d, p) for d in drivers_out.values() for p in d["points"]), key=lambda item: item[1][8])
    at_one = defaultdict(int)
    for reign in reigns:
        at_one[reign["driverId"]] += reign["consecutiveRaces"]
    longest = max(at_one, key=at_one.get)
    seasons = defaultdict(list)
    for car in cars_out.values():
        for point in car["points"]:
            seasons[(point[2], car["modelEntityId"], car["constructor"])].append(point[1])
    best_car = max(((key, values) for key, values in seasons.items() if len(values) >= 4),
                   key=lambda item: sum(item[1]) / len(item[1]))

    metrics = {
        "bestPrime": {
            "driverId": prime["id"], "driver": prime["name"], "value": prime["sustainedPrime"],
            "peak": prime["peakRating"], "races": prime["races"],
            **({"photo": v76_prime["photo"]} if v76_prime.get("driverId") == prime["id"] and v76_prime.get("photo") else {}),
        },
        "bestCareerCurve": {
            "driverId": curve["id"], "driver": curve["name"], "value": curve["greatnessScore"],
            "events": curve["events"], "stints": stints(drivers_out[curve["id"]]["points"]),
            "meanAdvantage": curve["meanAdvantage"],
        },
        "lowestCareerRating": {
            "driverId": low_career["id"], "driver": low_career["name"], "value": low_career["careerRating"],
            "races": low_career["races"], "prime": low_career["sustainedPrime"],
        },
        "lowestCurrentRating": {
            "driverId": low_current["id"], "driver": low_current["name"], "value": low_current["currentRating"],
            "races": low_current["races"],
        },
        "worstMoment": {
            "driverId": worst[0]["id"], "driver": worst[0]["name"], "value": worst[1][1],
            "season": worst[1][2], "event": worst[1][4],
        },
        "biggestRise": {
            "driverId": rise[0]["id"], "driver": rise[0]["name"], "value": rise[1][8],
            "season": rise[1][2], "event": rise[1][4],
        },
        "longestAtOne": {"driverId": longest, "driver": drivers_out[longest]["name"], "value": at_one[longest]},
        "bestCar": {
            "season": best_car[0][0], "model": best_car[0][1], "constructor": best_car[0][2],
            "events": len(best_car[1]), "value": round(sum(best_car[1]) / len(best_car[1]) * 100, 1),
        },
    }

    titles = {
        "position_only": ("Position-only ELO", ["v7_6.json (events, drivers)", "public/history/races (classified order)"]),
        "speed_only": ("Speed-only ELO", ["v7_6.json (events, drivers)", "public/history/races (qualifying laps, race fastest laps)"]),
    }
    meta = dict(base["meta"])
    meta.update(
        model=titles[kind][0],
        datasetId=kind,
        observations=observed_rows,
        sourceFiles=titles[kind][1],
    )
    meta.pop("liveOverlayApplied", None)
    return {
        "meta": meta,
        "events": events,
        "drivers": drivers_out,
        "leaders": [d["id"] for d in ordered[:8]],
        "cars": cars_out,
        "carLeaders": [car["id"] for car in sorted(cars_out.values(), key=lambda c: -c["dominanceScore"])[:8]],
        "rankings": {"drivers": ranking_drivers, "cars": ranking_cars},
        "metrics": metrics,
        "numberOneReigns": reigns,
    }


def main():
    base = json.loads((LAB / "data/datasets/v7_6.json").read_text("utf-8"))
    for kind in ("position_only", "speed_only"):
        payload = build(base, kind)
        (LAB / f"data/datasets/{kind}.json").write_text(dump(payload), "utf-8")
        top = ", ".join(f"{d['name']} {d['careerRating']}" for d in sorted(payload["drivers"].values(), key=lambda d: d["rank"])[:10])
        print(f"{kind}: {payload['meta']['observations']} rated rows · top: {top}")


if __name__ == "__main__":
    main()
