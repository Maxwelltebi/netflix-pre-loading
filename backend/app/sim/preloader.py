"""Our tool: count recent views, guess tomorrow's top videos, copy them at night."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field

from .catalog import Video
from .servers import PLANNED_SLOTS, EdgeServer

PLAN_AT = 2 * 60  # 02:00, start of the copy window
COPY_MINUTES = 40  # sim minutes to copy one video from main storage
HISTORY_WEIGHTS = (1.0, 0.5, 0.25)  # yesterday counts most
NEW_RELEASE_BOOST_MINUTES = 2 * 1440
NEW_RELEASE_BOOST = 1.2  # rank new releases above the current top video
FREE_SLOT_FROM = 7 * 60  # the free slot is for daytime surprises
FREE_SLOT_MIN_REQUESTS = 2

DayCounts = dict[str, dict[str, int]]  # city -> video -> views


def rank(city: str, videos: Iterable[Video], history: list[DayCounts], now: int) -> list[str]:
    """Count and guess: video ids for one city, most likely to be watched first."""
    scored: list[tuple[float, Video]] = []
    for v in videos:
        if v.release is not None and v.release > now:
            continue
        s = sum(w * day.get(city, {}).get(v.id, 0) for w, day in zip(HISTORY_WEIGHTS, history))
        scored.append((s, v))

    top = max([1.0, *(s for s, _ in scored)])
    boosted = [
        (max(s, top * NEW_RELEASE_BOOST) if v.release is not None and now - v.release < NEW_RELEASE_BOOST_MINUTES else s, v)
        for s, v in scored
    ]
    boosted.sort(key=lambda x: x[0], reverse=True)  # stable: ties keep catalog order
    return [v.id for _, v in boosted]


@dataclass
class Plan:
    added: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)
    moved_from_free_slot: list[str] = field(default_factory=list)


def apply_plan(server: EdgeServer, top: list[str]) -> Plan:
    """Copy: queue missing top videos into the slots of videos that dropped out, and clear the free slot."""
    top = top[:PLANNED_SLOTS]
    current = [s.video for s in server.slots]
    adds = [v for v in top if v not in current]
    plan = Plan()
    for slot in server.slots:
        if slot.video in top:
            continue
        new = adds.pop(0)
        plan.removed.append(slot.video)
        if server.flex == new:
            # Already stored in the free slot: move it, no copy needed.
            slot.video, slot.state, slot.progress = new, "ready", 0.0
            server.flex = None
            plan.moved_from_free_slot.append(new)
        else:
            slot.video, slot.state, slot.progress = new, "queued", 0.0
            plan.added.append(new)
    server.flex = None
    return plan


def advance_copies(server: EdgeServer) -> str | None:
    """Copy one sim minute's worth. Returns the video id if a copy just finished."""
    cur = next((s for s in server.slots if s.state == "copying"), None)
    if cur is None:
        cur = next((s for s in server.slots if s.state == "queued"), None)
        if cur is None:
            return None
        cur.state = "copying"
    cur.progress += 1 / COPY_MINUTES
    if cur.progress >= 1 - 1e-9:
        cur.state, cur.progress = "ready", 0.0
        return cur.video
    return None


def should_use_free_slot(outcome: str, time_of_day: int, requests_today: int) -> bool:
    """A video missing from the server and asked for more than once today goes in the free slot."""
    return outcome == "content" and time_of_day >= FREE_SLOT_FROM and requests_today >= FREE_SLOT_MIN_REQUESTS
