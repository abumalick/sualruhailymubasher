import json
import sys
from datetime import datetime, timezone

import httpx

from sualruhaily_agent import cli
from sualruhaily_agent.alerts import HEALTH_KEY, decide

ADMIN = "https://api.test/admin"
MORNING = datetime(2026, 11, 30, 6, 0, tzinfo=timezone.utc)   # 09:00 Medina
NIGHT = datetime(2026, 11, 30, 2, 0, tzinfo=timezone.utc)     # 05:00 Medina
CALM = {"ingest": {"at": "2026-11-30T05:40:00Z", "ok": True, "summary": "0 lessons"}}
CALM_NIGHT = {"ingest": {"at": "2026-11-30T01:40:00Z", "ok": True, "summary": "0 lessons"}}

# As GET /api/admin/attention returns them.
MISSING = {"key": "missing:dalil-talib:2026-11-19", "kind": "missing", "courseId": "dalil-talib", "courseTitle": "شرح دليل الطالب",
           "date": "2026-11-19", "section": None, "number": None, "ref": None, "detail": "", "liveSeen": True, "since": "2026-11-19"}
AUDIO = {"key": "tg:1200", "kind": "audio", "courseId": None, "courseTitle": None, "date": None, "section": None, "number": None,
         "ref": "tg:1200", "detail": "unrecognised · درس.mp3", "liveSeen": None, "since": "2026-11-30T05:00:00Z"}


def test_new_items_are_sent_once_grouped_by_course():
    first = decide([MISSING, AUDIO], CALM_NIGHT, {}, NIGHT, ADMIN)
    assert first.text == "\n".join([
        "سليمان الرحيلي مباشر — needs attention", "", "New (2):",
        "شرح دليل الطالب:", "• no recording for 2026-11-19 (live broadcast seen)",
        "No course:", "• audio post not classified: tg:1200 — unrecognised · درس.mp3",
        "", ADMIN,
    ])
    assert decide([MISSING, AUDIO], CALM_NIGHT, first.state, NIGHT, ADMIN).text is None


def test_a_daily_digest_lists_everything_still_open_from_eight():
    state = {"alerted": [MISSING["key"]], "digest_day": "2026-11-29"}
    digest = decide([MISSING], CALM, state, MORNING, ADMIN)
    assert "Open (1, 0 new):" in digest.text and "2026-11-19" in digest.text
    assert decide([MISSING], CALM, digest.state, MORNING, ADMIN).text is None
    assert decide([], CALM, {"digest_day": "2026-11-29"}, MORNING, ADMIN).text is None


def test_a_resolved_item_that_comes_back_is_sent_again():
    state = decide([MISSING], CALM_NIGHT, {}, NIGHT, ADMIN).state
    state = decide([], CALM_NIGHT, state, NIGHT, ADMIN).state
    assert decide([MISSING], CALM_NIGHT, state, NIGHT, ADMIN).text is not None


def test_a_failing_or_silent_ingest_is_alerted_once_until_it_recovers():
    failing = {"ingest": {"at": "2026-11-30T01:40:00Z", "ok": False, "summary": "crashed: KeyError"}}
    first = decide([], failing, {}, NIGHT, ADMIN)
    assert "• the channel job reports a problem: crashed: KeyError" in first.text
    assert decide([], failing, first.state, NIGHT, ADMIN).text is None
    silent = {"ingest": {"at": "2026-11-29T20:00:00Z", "ok": True, "summary": ""}}
    assert "has not run since 2026-11-29 23:00 (Medina)" in decide([], silent, {}, NIGHT, ADMIN).text
    assert HEALTH_KEY not in decide([], CALM_NIGHT, first.state, NIGHT, ADMIN).state["alerted"]


def server(seen, items=(MISSING,), beats=None):
    beats = beats or {"ingest": {"at": datetime.now(timezone.utc).isoformat(), "ok": True, "summary": ""}}
    def handler(request):
        seen.append((request.method, request.url.path, request.read()))
        if request.url.path == "/api/admin/attention":
            return httpx.Response(200, json=list(items))
        if request.url.path == "/api/admin/heartbeats":
            return httpx.Response(200, json=beats)
        return httpx.Response(204)

    return httpx.MockTransport(handler)


def setup(monkeypatch, tmp_path, exit_code):
    monkeypatch.setenv("API_BASE", "https://api.test")
    monkeypatch.setenv("ADMIN_TOKEN", "tok")
    monkeypatch.setenv("SUALRUHAILY_AGENT_CACHE", str(tmp_path / "cache"))
    out = tmp_path / "sent.txt"
    monkeypatch.setenv("ALERT_COMMAND", f"{sys.executable} -c \"import sys; open({str(out)!r}, 'ab').write(sys.stdin.buffer.read()); sys.exit({exit_code})\"")
    return out


def beats_sent(seen):
    return [json.loads(body) for method, path, body in seen if path == "/api/admin/heartbeat/alerts"]


def test_alerts_sends_through_the_command_and_remembers_only_after_success(monkeypatch, tmp_path):
    out = setup(monkeypatch, tmp_path, 1)
    seen = []
    assert cli.main(["alerts"], transport=server(seen)) == 1
    assert beats_sent(seen) == [{"ok": False, "summary": "send command exited 1; 1 open"}]
    assert not (tmp_path / "cache" / "alerts" / "state.json").exists()

    out = setup(monkeypatch, tmp_path, 0)
    seen = []
    assert cli.main(["alerts"], transport=server(seen)) == 0
    assert "no recording for 2026-11-19" in out.read_text()
    assert beats_sent(seen)[0]["ok"] is True
    assert json.loads((tmp_path / "cache" / "alerts" / "state.json").read_text())["alerted"] == [MISSING["key"]]


def test_a_busy_send_lock_is_retried_next_tick(monkeypatch, tmp_path):
    setup(monkeypatch, tmp_path, 75)
    seen = []
    assert cli.main(["alerts"], transport=server(seen)) == 0
    assert beats_sent(seen) == [{"ok": True, "summary": "1 open, sending deferred (lock busy)"}]
    assert not (tmp_path / "cache" / "alerts" / "state.json").exists()


def test_alerts_without_a_command_turns_the_heartbeat_red(monkeypatch, tmp_path):
    setup(monkeypatch, tmp_path, 0)
    monkeypatch.delenv("ALERT_COMMAND")
    seen = []
    assert cli.main(["alerts"], transport=server(seen)) == 1
    assert beats_sent(seen) == [{"ok": False, "summary": "ALERT_COMMAND is not set"}]


def test_a_flood_of_items_stays_within_one_telegram_message():
    gaps = [{**MISSING, "key": f"gap:kabair::{n}", "kind": "gap", "courseTitle": f"دورة {n % 30}", "section": "", "number": n,
             "detail": "x" * 80} for n in range(1, 600)]
    text = decide(gaps, CALM_NIGHT, {}, NIGHT, ADMIN).text
    assert len(text) <= 4096
    assert text.endswith(ADMIN)
    assert "… and" in text


def test_a_malformed_heartbeat_reports_the_failure(monkeypatch, tmp_path):
    setup(monkeypatch, tmp_path, 0)
    seen = []
    assert cli.main(["alerts"], transport=server(seen, beats={"ingest": {"ok": True}})) == 1
    assert beats_sent(seen) == [{"ok": False, "summary": "failed: KeyError"}]


def test_a_pause_notice_says_to_record_it_in_the_schedule():
    notice = {**AUDIO, "key": "tg:1135", "kind": "notice", "ref": "tg:1135", "detail": "تتوقف دروس شيخنا … يوم الثلاثاء ٦ / ٧ / ١٤٤٨"}
    text = decide([notice], CALM_NIGHT, {}, NIGHT, ADMIN).text
    assert "• pause or restart notice, record it in the schedule: tg:1135 — تتوقف دروس شيخنا … يوم الثلاثاء ٦ / ٧ / ١٤٤٨" in text
