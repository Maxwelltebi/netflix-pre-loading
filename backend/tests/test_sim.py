"""Checks from section 13 of the build doc."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.sim import preloader
from app.sim.router import route
from app.sim.servers import ORIGIN, STREAM_CAPACITY, EdgeServer, Slot
from app.sim.simulator import DAY, Simulation


def servers_with(**held: list[str]) -> dict[str, EdgeServer]:
    cities = ("accra", "lagos", "london", "newyork")
    return {c: EdgeServer(c, [Slot(v) for v in held.get(c, [])]) for c in cities}


# ---- router ----------------------------------------------------------------


def test_hit_when_city_server_has_video():
    r = route("accra", "bbb-1", servers_with(accra=["bbb-1"]))
    assert (r.outcome, r.served_by, r.src) == ("hit", "accra", "near")


def test_content_miss_served_by_nearby_city():
    r = route("accra", "bbb-1", servers_with(lagos=["bbb-1"]))
    assert (r.outcome, r.served_by, r.src) == ("content", "lagos", "neighbor")


def test_content_miss_served_by_main_storage():
    # London has it, but London is not Accra's pair.
    r = route("accra", "bbb-1", servers_with(london=["bbb-1"]))
    assert (r.outcome, r.served_by, r.src) == ("content", ORIGIN, "origin")


def test_health_miss_when_city_server_is_full():
    servers = servers_with(accra=["bbb-1"])
    servers["accra"].active = STREAM_CAPACITY
    r = route("accra", "bbb-1", servers)
    assert (r.outcome, r.served_by) == ("health", ORIGIN)


def test_video_still_copying_is_not_served():
    servers = servers_with()
    servers["accra"].slots = [Slot("bbb-1", "copying", 0.5)]
    assert route("accra", "bbb-1", servers).outcome == "content"


# ---- simulator -------------------------------------------------------------


@pytest.fixture
def sim() -> Simulation:
    s = Simulation(seed=7)
    s.viewers = []  # only background viewers unless a test adds its own
    return s


def test_fourth_viewer_in_one_city_gets_health_miss(sim: Simulation, monkeypatch):
    vid = sim.servers["accra"].slots[0].video
    monkeypatch.setattr(sim, "pick_video", lambda c: vid)
    sim.servers["lagos"].slots = []  # force main storage on a miss
    accra = sim.city_map["accra"]
    outcomes = [sim.spawn(accra, None).outcome for _ in range(4)]
    assert outcomes == ["hit", "hit", "hit", "health"]
    snap = sim.snapshot()
    accra_json = next(s for s in snap["servers"] if s["city"] == "accra")
    assert accra_json["active"] == 3 and accra_json["recentHealthMiss"]


def test_score_counts_match_sessions(sim: Simulation):
    for _ in range(3 * 60):
        sim.step_minute()
    s = sim.score
    assert s["n"] == s["hit"] + s["content"] + s["health"] > 0


def run_until(sim: Simulation, tod: int) -> None:
    for _ in range(DAY + 1):
        sim.step_minute()
        if sim.tod == tod:
            return
    raise AssertionError("time not reached")


def test_night_plan_copies_and_deletes(sim: Simulation):
    # Make yesterday's views point at four videos no server holds.
    held = {s.video for srv in sim.servers.values() for s in srv.slots}
    fresh = [v.id for v in sim.videos if v.id not in held][:4]
    sim.go_night()
    assert sim.tod == 110
    sim.history[0] = {c.id: {v: 10_000 for v in fresh} for c in sim.cities}
    run_until(sim, preloader.PLAN_AT)
    kinds = {e["kind"] for e in sim.events}
    assert {"plan", "delete"} <= kinds
    for srv in sim.servers.values():
        assert sorted(s.video for s in srv.slots) == sorted(fresh)
        assert srv.copying_now
    for _ in range(preloader.COPY_MINUTES * 4 + 1):
        sim.step_minute()
    for srv in sim.servers.values():
        assert all(s.state == "ready" for s in srv.slots)
    assert any(e["kind"] == "copy" and "copied from main storage" in e["text"] for e in sim.events)


def test_new_release_is_copied_next_night(sim: Simulation):
    vid = sim.release()
    assert not any(srv.has(vid) for srv in sim.servers.values())
    run_until(sim, preloader.PLAN_AT + preloader.COPY_MINUTES * 4 + 1)
    for srv in sim.servers.values():
        assert srv.has(vid)


def test_free_slot_takes_daytime_surprise(sim: Simulation, monkeypatch):
    run_until(sim, 12 * 60)
    sim.servers["accra"].flex = None
    sim.today_requests["accra"] = {}
    held = {s.video for s in sim.servers["accra"].slots}
    vid = next(v.id for v in sim.videos if v.id not in held)
    monkeypatch.setattr(sim, "pick_video", lambda c: vid)
    accra = sim.city_map["accra"]
    sim.spawn(accra, None)
    assert sim.servers["accra"].flex is None
    sim.spawn(accra, None)
    assert sim.servers["accra"].flex == vid


def test_pause_and_speed(sim: Simulation):
    t0 = sim.t
    sim.handle({"type": "toggle_pause"})
    sim.tick()
    assert sim.t == t0
    sim.handle({"type": "toggle_pause"})
    sim.handle({"type": "set_speed", "speed": 4})
    sim.tick()
    assert sim.t == t0 + 10


def test_viewers_sleep_at_night():
    sim = Simulation(seed=3)
    sim.go_night()
    run_until(sim, 3 * 60)
    assert all(v["session"] is None and v["asleep"] for v in sim.snapshot()["viewers"])


# ---- websocket -------------------------------------------------------------


def test_websocket_streams_state_and_takes_commands():
    with TestClient(app).websocket_connect("/ws?seed=1") as ws:
        assert ws.receive_json()["type"] == "hello"
        assert len(ws.receive_json()["videos"]) == 20
        ws.send_json({"type": "release"})
        seen = set()
        for _ in range(5):
            msg = ws.receive_json()
            seen.add(msg["type"])
            if msg["type"] == "catalog":
                assert len(msg["videos"]) == 21
        assert {"state", "catalog"} <= seen
