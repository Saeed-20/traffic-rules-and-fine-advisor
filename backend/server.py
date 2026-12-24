"""
Traffic Rules and Fine Advisor - Backend (AIC372)
Python standard library only - no installation needed.
Run:  python3 backend/server.py   then open http://localhost:8000
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
TAU = 0.70  # DL confidence threshold

# ---------------- Knowledge base: 25 Horn-clause rules (from Assignment 4) ----
# rule: (id, [body predicates], head predicate, readable text)
RULES = [
    ("R1", ["SpeedAboveLimit", "Drives"], "Violation(overspeeding)"),
    ("R2", ["SpeedFarAboveLimit", "Drives"], "Violation(severe_overspeeding)"),
    ("R3", ["NoHelmet", "RidesMotorcycle"], "Violation(no_helmet)"),
    ("R4", ["NoSeatBelt", "Drives"], "Violation(no_seat_belt)"),
    ("R5", ["RedLightCrossed", "Drives"], "Violation(red_light)"),
    ("R6", ["WrongWay", "Drives"], "Violation(wrong_way)"),
    ("R7", ["UsingPhone", "Drives"], "Violation(phone_use)"),
    ("R8", ["NoLicence"], "Violation(no_licence)"),
    ("R9", ["ExpiredLicence"], "Violation(expired_licence)"),
    ("R10", ["IllegalParking", "Owns"], "Violation(illegal_parking)"),
    ("R11", ["Violation"], "FineApplicable"),
    ("R12", ["Violation(overspeeding)"], "FineCategory(moderate)"),
    ("R13", ["Violation(severe_overspeeding)"], "FineCategory(major)"),
    ("R14", ["Violation(red_light)"], "FineCategory(major)"),
    ("R15", ["Violation(no_helmet)"], "FineCategory(minor)"),
    ("R16", ["FineApplicable", "PreviousViolations(many)"], "RepeatOffender"),
    ("R17", ["RepeatOffender"], "FineCategory(enhanced)"),
    ("R18", ["RepeatOffender", "Violation(severe_overspeeding)"], "LicenceReview"),
    ("R19", ["Violation(no_licence)"], "LicenceReview"),
    ("R20", ["FineApplicable", "EmergencyVehicle", "Drives", "OnDuty"], "FineWaived"),
    ("R21", ["FineApplicable", "FineWaived"], "ConflictResolved(exception_overrides_fine)"),
    ("R22", ["Violation(no_helmet)"], "Advice(wear_helmet)"),
    ("R23", ["Violation(overspeeding)"], "Advice(reduce_speed)"),
    ("R24", ["Violation(phone_use)"], "Advice(stop_phone_use)"),
    ("R25", ["FineApplicable"], "Advice(pay_fine_and_follow_rules)"),
]

ADVICE_TEXT = {
    "wear_helmet": "Wear a helmet on every ride.",
    "reduce_speed": "Reduce speed and stay within the posted limit.",
    "stop_phone_use": "Do not use a phone while driving.",
    "pay_fine_and_follow_rules": "Pay the fine and follow the traffic rules.",
}
FINE_NOTE = "Fine category only - official amount must be verified from the current schedule."


def advise(data):
    """Forward chaining over the facts built from the web form."""
    driver = (data.get("driver") or "driver1").strip() or "driver1"
    vehicle = (data.get("vehicle") or "car1").strip() or "car1"
    speed = float(data.get("speed") or 0)
    limit = float(data.get("limit") or 60)
    confidence = float(data.get("confidence", 0.9))
    checks = data.get("checks") or {}

    facts, trace, dl_log = [], [], []

    def add(fact, source):
        if fact not in facts:
            facts.append(fact)
            trace.append({"fact": fact, "source": source})

    add(f"Drives({driver}, {vehicle})", "form")
    if checks.get("motorcycle"):
        add(f"RidesMotorcycle({driver})", "form")
    if checks.get("owner"):
        add(f"Owns({driver}, {vehicle})", "form")
    if checks.get("previous_many"):
        add(f"PreviousViolations({driver}, many)", "form")
    if checks.get("emergency"):
        add(f"EmergencyVehicle({vehicle})", "form")
    if checks.get("on_duty"):
        add(f"OnDuty({driver})", "form")

    # Licence facts come from the form (not DL)
    if data.get("licence") == "none":
        add(f"NoLicence({driver})", "form")
    elif data.get("licence") == "expired":
        add(f"ExpiredLicence({driver})", "form")

    # DL-detected evidence: accepted only if confidence >= tau
    dl_candidates = []
    if speed > limit:
        dl_candidates.append(("speed_above_limit", f"SpeedAboveLimit({vehicle})"))
    if speed >= limit + 30:
        dl_candidates.append(("speed_far_above_limit", f"SpeedFarAboveLimit({vehicle})"))
    for key, label, fact in [
        ("no_helmet", "no_helmet", f"NoHelmet({driver})"),
        ("no_seat_belt", "no_seat_belt", f"NoSeatBelt({driver})"),
        ("red_light", "red_light_crossed", f"RedLightCrossed({vehicle})"),
        ("wrong_way", "wrong_way", f"WrongWay({vehicle})"),
        ("phone", "using_phone", f"UsingPhone({driver})"),
        ("illegal_parking", "illegal_parking", f"IllegalParking({vehicle})"),
    ]:
        if checks.get(key):
            dl_candidates.append((label, fact))

    for label, fact in dl_candidates:
        if confidence >= TAU:
            dl_log.append({"label": label, "confidence": confidence, "accepted": True})
            add(fact, f"DL p={confidence:.2f} >= tau {TAU}")
        else:
            dl_log.append({"label": label, "confidence": confidence, "accepted": False})

    # ---- forward chaining to fixpoint, recording the reasoning trace ----
    def has(pred):
        return any(f == pred or f.startswith(pred + "(") for f in facts)

    def violation(kind):
        return f"Violation({driver}, {kind})" in facts

    changed = True
    while changed:
        changed = False
        for rid, body, head in RULES:
            ok = True
            for atom in body:
                if atom.startswith("Violation("):
                    ok &= violation(atom[len("Violation("):-1])
                elif atom == "Violation":
                    ok &= any(f.startswith(f"Violation({driver},") for f in facts)
                elif atom == "PreviousViolations(many)":
                    ok &= f"PreviousViolations({driver}, many)" in facts
                else:
                    ok &= has(atom)
            if not ok:
                continue
            if head.startswith("Violation("):
                new = f"Violation({driver}, {head[len('Violation('):-1]})"
            elif head.startswith("FineCategory("):
                new = f"FineCategory({driver}, {head[len('FineCategory('):-1]})"
            elif head.startswith("Advice("):
                new = f"Advice({driver}, {head[len('Advice('):-1]})"
            elif head.startswith("ConflictResolved("):
                new = f"ConflictResolved({driver}, exception_overrides_fine)"
            else:
                new = f"{head}({driver})"
            if new not in facts:
                facts.append(new)
                trace.append({"fact": new, "source": f"{rid}: {' AND '.join(body)} -> {head}"})
                changed = True

    violations = [f.split(", ")[1][:-1] for f in facts if f.startswith(f"Violation({driver},")]
    categories = [f.split(", ")[1][:-1] for f in facts if f.startswith(f"FineCategory({driver},")]
    advice = [ADVICE_TEXT[a] for a in
              (f.split(", ")[1][:-1] for f in facts if f.startswith(f"Advice({driver},"))
              if a in ADVICE_TEXT]
    waived = f"FineWaived({driver})" in facts
    return {
        "driver": driver, "vehicle": vehicle,
        "excess_speed": max(0, speed - limit),
        "violations": violations,
        "fine_applicable": f"FineApplicable({driver})" in facts and not waived,
        "fine_waived": waived,
        "fine_categories": categories,
        "repeat_offender": f"RepeatOffender({driver})" in facts,
        "licence_review": f"LicenceReview({driver})" in facts,
        "advice": advice,
        "dl": dl_log, "tau": TAU,
        "facts": facts, "trace": trace,
        "note": FINE_NOTE,
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self.send_json({"status": "ok", "rules": len(RULES), "tau": TAU})
        if path == "/api/rules":
            return self.send_json({"rules": [
                {"id": r, "body": b, "head": h} for r, b, h in RULES]})
        name = "index.html" if path in ("/", "") else path.lstrip("/")
        file = (FRONTEND / name).resolve()
        if FRONTEND.resolve() not in file.parents and file != FRONTEND.resolve():
            return self.send_json({"error": "not found"}, 404)
        if not file.is_file():
            return self.send_json({"error": "not found"}, 404)
        types = {".html": "text/html", ".css": "text/css", ".js": "text/javascript"}
        body = file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", types.get(file.suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if urlparse(self.path).path != "/api/advise":
            return self.send_json({"error": "not found"}, 404)
        try:
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length) or b"{}")
            return self.send_json(advise(data))
        except Exception as exc:  # keep API errors readable for the demo
            return self.send_json({"error": str(exc)}, 400)


if __name__ == "__main__":
    print("Traffic Rules and Fine Advisor -> http://localhost:8000")
    ThreadingHTTPServer(("localhost", 8000), Handler).serve_forever()
