"""Nearby city servers. Main storage is implicit: it holds every video and never fills up."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

PLANNED_SLOTS = 4  # filled by our tool each night
TOTAL_SLOTS = PLANNED_SLOTS + 1  # plus one free slot for daytime surprises
STREAM_CAPACITY = 3  # viewers one server can serve at once

ORIGIN = "origin"

SlotState = Literal["ready", "queued", "copying"]


@dataclass
class Slot:
    video: str
    state: SlotState = "ready"
    progress: float = 0.0  # 0..1 while copying


@dataclass
class EdgeServer:
    city: str
    slots: list[Slot] = field(default_factory=list)
    flex: str | None = None  # video held in the free slot
    active: int = 0  # viewers being served right now
    last_health_miss: int = -999  # sim minute
    copy_flash: int = 0  # real-time ticks left on the "just copied" route

    def has(self, video: str) -> bool:
        if self.flex == video:
            return True
        return any(s.video == video and s.state == "ready" for s in self.slots)

    def has_free_stream(self) -> bool:
        return self.active < STREAM_CAPACITY

    @property
    def pending_copies(self) -> bool:
        return any(s.state != "ready" for s in self.slots)

    @property
    def copying_now(self) -> bool:
        return any(s.state == "copying" for s in self.slots)

    def to_json(self, now: int, recent_minutes: int) -> dict:
        return {
            "city": self.city,
            "slots": [{"video": s.video, "state": s.state, "progress": round(s.progress, 3)} for s in self.slots],
            "flex": self.flex,
            "active": self.active,
            "capacity": STREAM_CAPACITY,
            "pending": self.pending_copies,
            "copyingNow": self.copying_now,
            "copyFlash": self.copy_flash > 0,
            "recentHealthMiss": now - self.last_health_miss < recent_minutes,
        }
