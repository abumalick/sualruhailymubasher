import shlex
import subprocess
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

MEDINA = timezone(timedelta(hours=3))
DIGEST_HOUR = 8
STALE = timedelta(hours=2)
LOCK_BUSY = 75
HEALTH_KEY = "health:ingest"
PER_COURSE = 8
MAX_CHARS = 3500


@dataclass
class Decision:
    text: str | None
    state: dict
    new: int = 0
    open: int = 0


def _ingest_problem(beat: dict | None, now: datetime) -> str | None:
    if not beat:
        return None
    at = datetime.fromisoformat(beat["at"].replace("Z", "+00:00"))
    if not beat.get("ok"):
        return f"the channel job reports a problem: {beat.get('summary', '')}"
    if now - at > STALE:
        return f"the channel job has not run since {at.astimezone(MEDINA):%Y-%m-%d %H:%M} (Medina)"
    return None


def describe(item: dict) -> str:
    kind, ref, detail = item["kind"], item.get("ref"), item.get("detail") or ""
    if kind == "missing":
        live = "live broadcast seen" if item.get("liveSeen") else "no live broadcast seen"
        return f"no recording for {item['date']} ({live})"
    if kind == "gap":
        section = f" in {item['section']}" if item.get("section") else ""
        return f"lesson number {item['number']}{section} is missing"
    label = {"audio": "audio post not classified", "failed": "download or upload failed", "conflict": "lesson number clash", "notice": "pause or restart notice, record it in the schedule"}
    return f"{label.get(kind, kind)}: {ref}" + (f" — {detail}" if detail else "")


def _grouped(items: list[dict]) -> list[str]:
    groups: dict[str, list[str]] = {}
    for item in items:
        groups.setdefault(item.get("courseTitle") or "No course", []).append(describe(item))
    out = []
    for course, lines in groups.items():
        out += [course + ":", *(f"• {x}" for x in lines[:PER_COURSE])]
        if len(lines) > PER_COURSE:
            out.append(f"• … and {len(lines) - PER_COURSE} more")
    return out


def decide(items: list[dict], beats: dict, state: dict, now: datetime, admin_url: str) -> Decision:
    """What to send this tick. New items are sent once; while anything is open, one digest a day from 08:00 Medina.
    The returned state is saved only once the message went out."""
    problem = _ingest_problem(beats.get("ingest"), now)
    if problem:
        items = [{"key": HEALTH_KEY, "kind": "health", "courseTitle": "Channel job", "detail": problem}, *items]
    alerted = set(state.get("alerted", []))
    open_keys = [i["key"] for i in items]
    new = [i for i in items if i["key"] not in alerted]
    today = now.astimezone(MEDINA).date().isoformat()
    digest_due = bool(items) and now.astimezone(MEDINA).hour >= DIGEST_HOUR and state.get("digest_day") != today
    next_state = {"alerted": open_keys, "digest_day": today if digest_due else state.get("digest_day")}
    if not new and not digest_due:
        return Decision(None, next_state, 0, len(items))

    shown = items if digest_due else new
    title = f"Open ({len(items)}, {len(new)} new):" if digest_due else f"New ({len(new)}):"
    health = [f"• {i['detail']}" for i in shown if i["kind"] == "health"]
    parts = ["سليمان الرحيلي مباشر — needs attention", "", title, *health, *_grouped([i for i in shown if i["kind"] != "health"])]
    body = "\n".join(parts)
    if len(body) > MAX_CHARS:
        body = body[: MAX_CHARS - 40].rsplit("\n", 1)[0] + "\n… (cut, see /admin)"
    return Decision(f"{body}\n\n{admin_url}", next_state, len(new), len(items))


def send(command: str, text: str) -> int:
    return subprocess.run(shlex.split(command), input=text.encode(), timeout=300).returncode
