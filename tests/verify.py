import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def read(rel_path: str) -> str:
    return (ROOT / rel_path).read_text(encoding="utf-8")


def parse_number(text: str, key: str) -> float:
    match = re.search(rf"\b{re.escape(key)}:\s*(-?\d+(?:\.\d+)?)", text)
    assert match, f"Missing numeric setting '{key}' in js/main.js"
    return float(match.group(1))


def load_settings_from_js(js: str) -> dict:
    start = js.index("const Settings = Object.freeze({")
    end = js.index("});", start)
    block = js[start:end]

    chute_a = re.search(r"A:\s*Object\.freeze\(\{\s*min:\s*(\d+),\s*max:\s*(\d+)\s*\}\)", block)
    chute_b = re.search(r"B:\s*Object\.freeze\(\{\s*min:\s*(\d+),\s*max:\s*(\d+)\s*\}\)", block)
    focus_a = re.search(r"focusCenters:\s*Object\.freeze\(\{\s*A:\s*(\d+),\s*B:\s*(\d+)\s*\}\)", block)
    nodes_m = re.search(r"nodeCenters:\s*Object\.freeze\(\[(\d+),\s*(\d+)\]\)", block)
    assert chute_a and chute_b and focus_a and nodes_m, "Failed to parse geometry from Settings"

    return {
        "maxFrameDelta": parse_number(block, "maxFrameDelta"),
        "ionSpeed": parse_number(block, "ionSpeed"),
        "ionMinimumDrift": parse_number(block, "ionMinimumDrift"),
        "ionMaximumSpeed": parse_number(block, "ionMaximumSpeed"),
        "ionDamping": parse_number(block, "ionDamping"),
        "ionMaximumLifetime": parse_number(block, "ionMaximumLifetime"),
        "ionRadius": parse_number(block, "ionRadius"),
        "fieldAcceleration": parse_number(block, "fieldAcceleration"),
        "fieldAccelerationLimit": parse_number(block, "fieldAccelerationLimit"),
        "windingTubeHalfWidth": parse_number(block, "windingTubeHalfWidth"),
        "startX": parse_number(block, "startX"),
        "forkX": parse_number(block, "forkX"),
        "branchEndX": parse_number(block, "branchEndX"),
        "forkCenterY": parse_number(block, "forkCenterY"),
        "minY": parse_number(block, "minY"),
        "maxY": parse_number(block, "maxY"),
        "branchHalfWidthStart": parse_number(block, "branchHalfWidthStart"),
        "branchHalfWidthEnd": parse_number(block, "branchHalfWidthEnd"),
        "focusCenters": {"A": int(focus_a.group(1)), "B": int(focus_a.group(2))},
        "focusTolerance": parse_number(block, "focusTolerance"),
        "nodeCenters": [int(nodes_m.group(1)), int(nodes_m.group(2))],
        "nodeHalfWidth": parse_number(block, "nodeHalfWidth"),
        "fieldStrengthMin": parse_number(block, "fieldStrengthMin"),
        "fieldStrengthMax": parse_number(block, "fieldStrengthMax"),
        "defaultFieldStrength": parse_number(block, "defaultFieldStrength"),
        "chuteEntryX": parse_number(block, "chuteEntryX"),
        "chuteBounds": {
            "A": {"min": int(chute_a.group(1)), "max": int(chute_a.group(2))},
            "B": {"min": int(chute_b.group(1)), "max": int(chute_b.group(2))},
        },
        "threadRadius": parse_number(block, "threadRadius"),
        "introBalanceTolerance": parse_number(block, "introBalanceTolerance"),
        "advancedBalanceTolerance": parse_number(block, "advancedBalanceTolerance"),
        "focusBase": int(parse_number(block, "focusBase")),
        "focusBonusMax": int(parse_number(block, "focusBonusMax")),
        "delivery": int(parse_number(block, "delivery")),
        "escapePenalty": int(parse_number(block, "escapePenalty")),
        "lossPenalty": int(parse_number(block, "lossPenalty")),
    }


def create_route(commands):
    points = [{"x": 131.0, "y": 402.0}]
    distances = [0.0]
    current = dict(points[0])
    for kind, vals in commands:
        if kind == "curve":
            x1, y1, x2, y2, ex, ey = vals
            for step in range(1, 33):
                t = step / 32
                inv = 1 - t
                points.append({
                    "x": (inv**3)*current["x"] + 3*(inv**2)*t*x1 + 3*inv*(t**2)*x2 + (t**3)*ex,
                    "y": (inv**3)*current["y"] + 3*(inv**2)*t*y1 + 3*inv*(t**2)*y2 + (t**3)*ey,
                })
        else:
            ex, ey = vals
            seg_len = math.hypot(ex - current["x"], ey - current["y"])
            steps = max(1, math.ceil(seg_len / 4))
            for step in range(1, steps + 1):
                r = step / steps
                points.append({
                    "x": current["x"] + (ex - current["x"]) * r,
                    "y": current["y"] + (ey - current["y"]) * r,
                })
        current = points[-1]

    length = 0.0
    for i in range(1, len(points)):
        length += math.hypot(points[i]["x"] - points[i-1]["x"], points[i]["y"] - points[i-1]["y"])
        distances.append(length)

    def position_at(dist):
        bd = max(0.0, min(dist, length))
        low, high = 1, len(distances) - 1
        while low < high:
            mid = (low + high) // 2
            if distances[mid] < bd:
                low = mid + 1
            else:
                high = mid
        idx = low
        fr, to = points[idx-1], points[idx]
        sl = distances[idx] - distances[idx-1]
        ratio = 0.0 if sl == 0 else (bd - distances[idx-1]) / sl
        return {
            "x": fr["x"] + (to["x"] - fr["x"]) * ratio,
            "y": fr["y"] + (to["y"] - fr["y"]) * ratio,
            "tx": 1.0 if sl == 0 else (to["x"] - fr["x"]) / sl,
            "ty": 0.0 if sl == 0 else (to["y"] - fr["y"]) / sl,
        }

    return length, position_at


INTRO_ROUTE = create_route([
    ("curve", [95, 402, 95, 360, 132, 360]),
    ("curve", [169, 360, 169, 402, 132, 402]),
    ("curve", [104, 402, 105, 375, 132, 375]),
    ("curve", [157, 375, 158, 397, 137, 397]),
    ("line", [236, 397]),
    ("curve", [251, 397, 254, 411, 266, 411]),
    ("line", [671, 411]),
    ("curve", [688, 411, 692, 397, 692, 380]),
    ("line", [692, 304]),
])

ADV_ROUTE = create_route([
    ("curve", [95, 402, 95, 360, 132, 360]),
    ("curve", [169, 360, 169, 402, 132, 402]),
    ("curve", [104, 402, 105, 375, 132, 375]),
    ("curve", [157, 375, 158, 397, 137, 397]),
    ("line", [236, 397]),
    ("curve", [251, 397, 254, 383, 270, 383]),
    ("curve", [287, 383, 290, 415, 307, 415]),
    ("curve", [324, 415, 327, 383, 344, 383]),
    ("curve", [361, 383, 364, 415, 381, 415]),
    ("curve", [398, 415, 401, 383, 418, 383]),
    ("curve", [435, 383, 438, 415, 455, 415]),
    ("curve", [472, 415, 475, 383, 492, 383]),
    ("curve", [509, 383, 512, 397, 528, 397]),
    ("line", [671, 397]),
    ("curve", [688, 397, 692, 383, 692, 366]),
    ("line", [692, 304]),
])


def simulate_ion(s: dict, route, hazards_active: bool, nodes, dt: float = 1 / 60):
    length, pos_at = route
    curtains = [
        {"x": 746, "gaps": [{"minY": 280, "maxY": 324}]},
        {"x": 800, "gaps": [{"minY": 268, "maxY": 298}, {"minY": 308, "maxY": 340}]},
    ]
    threads = []
    for c in curtains:
        segs = []
        sy = s["minY"]
        for g in c["gaps"]:
            if g["minY"] > sy:
                segs.append((c["x"], sy, g["minY"]))
            sy = g["maxY"]
        if sy < s["maxY"]:
            segs.append((c["x"], sy, s["maxY"]))
        threads.append(segs)

    ion = {"x": 131.0, "y": 402.0, "vx": s["ionSpeed"], "vy": 0.0, "speed": s["ionSpeed"], "dist": 0.0, "in_tube": True, "age": 0.0}
    focused = False
    focus_bonus = 0
    while ion["age"] < s["ionMaximumLifetime"]:
        prev = dict(ion)
        damping = math.exp(-s["ionDamping"] * dt)
        if ion["in_tube"]:
            ion["speed"] = max(s["ionMinimumDrift"], min(s["ionSpeed"], ion["speed"] * damping))
            ion["dist"] = min(length, ion["dist"] + ion["speed"] * dt)
            pos = pos_at(ion["dist"])
            ion["x"], ion["y"] = pos["x"], pos["y"]
            ion["vx"] = pos["tx"] * ion["speed"]
            ion["vy"] = pos["ty"] * ion["speed"]
            if ion["dist"] >= length:
                ion["in_tube"] = False
                ion["vx"] = ion["speed"]
                ion["vy"] = 0.0
        else:
            acc = 0.0
            for idx, n in enumerate(nodes):
                dist = abs(ion["x"] - s["nodeCenters"][idx])
                if dist <= s["nodeHalfWidth"] and n["poles"] > 0:
                    edge = min(1.0, (s["nodeHalfWidth"] - dist) / 4.0)
                    acc += n["dir"] * s["fieldAcceleration"] * n["str"] * (n["poles"] / 4.0) * edge
            acc = max(-s["fieldAccelerationLimit"], min(s["fieldAccelerationLimit"], acc))
            ion["vy"] += acc * dt
            ion["vx"] = max(s["ionMinimumDrift"], min(s["ionSpeed"], ion["vx"] * damping))
            ion["vy"] *= damping
            max_vy = math.sqrt(max(0.0, s["ionMaximumSpeed"] ** 2 - ion["vx"] ** 2))
            ion["vy"] = max(-max_vy, min(max_vy, ion["vy"]))
            ion["x"] += ion["vx"] * dt
            ion["y"] += ion["vy"] * dt
        ion["age"] += dt

        if hazards_active and not ion["in_tube"] and ion["vx"] > 0:
            for segs in threads:
                x = segs[0][0]
                if prev["x"] < x <= ion["x"]:
                    p = (x - prev["x"]) / (ion["x"] - prev["x"])
                    cy = prev["y"] + (ion["y"] - prev["y"]) * p
                    for _, mn, mx in segs:
                        ny = max(mn, min(cy, mx))
                        if abs(cy - ny) <= s["ionRadius"] + s["threadRadius"]:
                            return {"outcome": "lost", "reason": "tangled warp threads"}

        if not ion["in_tube"] and ion["x"] >= s["startX"]:
            if ion["x"] < s["forkX"]:
                if ion["y"] - s["ionRadius"] < s["minY"] or ion["y"] + s["ionRadius"] > s["maxY"]:
                    return {"outcome": "lost", "reason": "quadrupole chamber wall"}
            elif ion["x"] < s["chuteEntryX"]:
                prog = min(1.0, max(0.0, (ion["x"] - s["forkX"]) / (s["branchEndX"] - s["forkX"])))
                hw = s["branchHalfWidthStart"] + (s["branchHalfWidthEnd"] - s["branchHalfWidthStart"]) * prog
                uc = s["forkCenterY"] + (s["focusCenters"]["A"] - s["forkCenterY"]) * prog
                lc = s["forkCenterY"] + (s["focusCenters"]["B"] - s["forkCenterY"]) * prog
                if min(abs(ion["y"] - uc), abs(ion["y"] - lc)) > hw:
                    return {"outcome": "lost", "reason": "chute fork wall"}

        if not ion["in_tube"] and ion["vx"] > 0 and prev["x"] < s["chuteEntryX"] <= ion["x"]:
            p = (s["chuteEntryX"] - prev["x"]) / (ion["x"] - prev["x"])
            cy = prev["y"] + (ion["y"] - prev["y"]) * p
            for k, b in s["chuteBounds"].items():
                if b["min"] + s["ionRadius"] <= cy <= b["max"] - s["ionRadius"]:
                    return {"outcome": "delivered", "chute": k, "y": cy, "focused": focused, "focus_bonus": focus_bonus}
            return {"outcome": "lost", "reason": "missed chute"}

        if not ion["in_tube"] and not focused and prev["x"] < s["branchEndX"] <= ion["x"]:
            p = (s["branchEndX"] - prev["x"]) / (ion["x"] - prev["x"])
            cy = prev["y"] + (ion["y"] - prev["y"]) * p
            for k, fc in s["focusCenters"].items():
                err = abs(cy - fc)
                if err <= s["focusTolerance"]:
                    focused = True
                    focus_bonus = s["focusBase"] + round((1 - err / s["focusTolerance"]) * s["focusBonusMax"])

    return {"outcome": "lost", "reason": "unstable flight"}


def run_tests():
    checks = []
    html = read("index.html")
    css = read("css/style.css")
    js = read("js/main.js")
    s = load_settings_from_js(js)

    # 1. Static asset & DOM integrity
    checks.append(("Asset links exist", (ROOT / "css/style.css").exists() and (ROOT / "js/main.js").exists()))
    ids = set(re.findall(r'id="([^"]+)"', html))
    js_ids = set(re.findall(r'querySelector\("#([^"]+)"\)', js))
    checks.append(("All JS #ID queries exist in HTML", len(js_ids - ids) == 0))
    checks.append(("Zero empty catch blocks", len(re.findall(r"catch\s*\([^)]*\)\s*\{\s*\}", js)) == 0))
    checks.append(("Balanced JS braces & parens", js.count("{") == js.count("}") and js.count("(") == js.count(")")))
    checks.append(("CSS prefers-reduced-motion present", "@media (prefers-reduced-motion: reduce)" in css))

    # 2. Settings & geometry invariants
    checks.append((
        "Settings strength & chute bounds valid",
        s["fieldStrengthMin"] < s["defaultFieldStrength"] < s["fieldStrengthMax"]
        and s["chuteBounds"]["A"]["max"] - s["chuteBounds"]["A"]["min"] > 2 * s["ionRadius"]
        and s["chuteBounds"]["B"]["max"] - s["chuteBounds"]["B"]["min"] > 2 * s["ionRadius"],
    ))
    checks.append((
        "Node centers inside chamber",
        all(s["startX"] < cx < s["forkX"] for cx in s["nodeCenters"]),
    ))

    # 3. Full Level 1 + Level 2 completion simulation
    counts = {"A": 0, "B": 0}
    score = 0
    l1_shots = [
        ("A", [{"dir": -1, "str": 1.0, "poles": 4}, {"dir": 1, "str": 0.65, "poles": 3}]),
        ("B", [{"dir": 1, "str": 1.0, "poles": 4}, {"dir": -1, "str": 0.65, "poles": 3}]),
    ]
    for target, nodes in l1_shots:
        res = simulate_ion(s, INTRO_ROUTE, False, nodes)
        assert res["outcome"] == "delivered" and res["chute"] == target, f"L1 failed: {res}"
        counts[target] += 1
        score += res["focus_bonus"] + s["delivery"]
    l1_diff = abs(counts["A"] / 3 - counts["B"] / 3)
    checks.append(("Level 1 A->B completion & 25% balance", counts == {"A": 1, "B": 1} and l1_diff <= s["introBalanceTolerance"]))

    l2_shots = [
        ("A", [{"dir": -1, "str": 1.05, "poles": 4}, {"dir": 1, "str": 0.75, "poles": 4}]),
        ("B", [{"dir": 1, "str": 1.05, "poles": 4}, {"dir": -1, "str": 0.75, "poles": 4}]),
        ("A", [{"dir": -1, "str": 1.05, "poles": 4}, {"dir": 1, "str": 0.75, "poles": 4}]),
        ("B", [{"dir": 1, "str": 1.05, "poles": 4}, {"dir": -1, "str": 0.75, "poles": 4}]),
    ]
    for target, nodes in l2_shots:
        res = simulate_ion(s, ADV_ROUTE, True, nodes)
        assert res["outcome"] == "delivered" and res["chute"] == target, f"L2 failed: {res}"
        counts[target] += 1
        score += res["focus_bonus"] + s["delivery"]
    l2_diff = abs(counts["A"] / 3 - counts["B"] / 3)
    checks.append(("Level 2 A->B->A->B completion & 15% balance", counts == {"A": 3, "B": 3} and l2_diff <= s["advancedBalanceTolerance"]))
    checks.append(("Full run scoring positive & consistent", score >= 6 * (s["delivery"] + s["focusBase"])))

    # 4. Loss condition verification
    r_hazard = simulate_ion(s, ADV_ROUTE, True, [{"dir": -1, "str": 0.65, "poles": 1}, {"dir": -1, "str": 0.65, "poles": 1}])
    checks.append(("Level 2 center hazard triggers tangled warp threads", r_hazard["outcome"] == "lost" and r_hazard["reason"] == "tangled warp threads"))

    r_fork = simulate_ion(s, INTRO_ROUTE, False, [{"dir": -1, "str": 1.35, "poles": 4}, {"dir": -1, "str": 1.35, "poles": 4}])
    checks.append(("Over-deflection triggers chute fork/chamber loss", r_fork["outcome"] == "lost" and r_fork["reason"] in ("chute fork wall", "quadrupole chamber wall")))

    r_misroute = simulate_ion(s, INTRO_ROUTE, False, [{"dir": 1, "str": 1.0, "poles": 4}, {"dir": -1, "str": 0.65, "poles": 3}])
    checks.append(("Aiming B when target is A delivers B (misroute trigger)", r_misroute["outcome"] == "delivered" and r_misroute["chute"] == "B"))

    passed = sum(1 for _, ok in checks if ok)
    for name, ok in checks:
        print(f"{'[PASS]' if ok else '[FAIL]'} {name}")
    print(f"Summary: {passed}/{len(checks)} checks passed.")
    return 0 if passed == len(checks) else 1


if __name__ == "__main__":
    sys.exit(run_tests())
