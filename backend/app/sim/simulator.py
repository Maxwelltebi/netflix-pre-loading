"""The simulator: runs the clock, creates viewers, picks what they watch, and drives the other parts."""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field

from . import preloader
from .catalog import SPRING, Video, starting_catalog
from .router import NEIGHBOR, route
from .servers import ORIGIN, EdgeServer, Slot

DAY = 1440
START_TIME = 18 * 60  # Day 1, 18:00
SLEEP_FROM, SLEEP_UNTIL = 1 * 60, 7 * 60  # on-screen viewers sleep 01:00 to 07:00
NIGHT_FROM = 22 * 60  # night on the clock: 22:00 to 07:00
EVENING_FROM = 17 * 60
COPY_WINDOW_END = 6 * 60
NIGHT_JUMP_TO = 110  # 01:50, just before the plan at 02:00
DAY_JUMP_TO = 450  # 07:30, after the night copies

SPEEDS = (0.5, 1, 2, 5, 10)  # sim minutes per real tick
SPEED_LABELS = ("0.5x", "1x", "2x", "5x", "10x")
TICK_SECONDS = 0.1

# Relative number of people pressing play in each hour of the day.
HOURLY_DEMAND = (
    0.35, 0.2, 0.1, 0.06, 0.05, 0.08, 0.2, 0.4, 0.5, 0.55, 0.6, 0.65,
    0.7, 0.65, 0.6, 0.65, 0.75, 0.9, 1.1, 1.35, 1.5, 1.45, 1.15, 0.7,
)
BACKGROUND_PLAY_RATE = 0.06  # chance per city per sim minute, scaled by HOURLY_DEMAND

FAVORITE_BOOST = 2.5
START_DELAY_SECONDS = {"near": 0.3, "neighbor": 0.9, "origin": 2.6}  # modeled
BUFFER_TICKS = {"near": 3, "neighbor": 8, "origin": 18}
COPY_FLASH_TICKS = 14
RECENT_HEALTH_MINUTES = 20
MAX_EVENTS = 30

OUTCOME_WORDS = {"hit": "hit", "content": "content miss", "health": "health miss"}


@dataclass
class City:
    id: str
    name: str
    side: str  # "left" or "right" of the screen
    favorite_film: str
    taste: dict[str, float] = field(default_factory=dict)


CITY_SPECS = (
    ("accra", "Accra", "left", "sintel"),
    ("lagos", "Lagos", "left", "bbb"),
    ("london", "London", "right", "tos"),
    ("newyork", "New York", "right", "ed"),
)


@dataclass
class Session:
    city: str
    video: str
    start: int
    end: float
    outcome: str
    served_by: str
    src: str
    start_sec: float
    viewer: int | None  # index of the on-screen viewer, None for background viewers

    def to_json(self) -> dict:
        return {
            "video": self.video,
            "start": self.start,
            "end": self.end,
            "outcome": self.outcome,
            "servedBy": self.served_by,
            "src": self.src,
            "startSec": round(self.start_sec, 2),
        }


@dataclass
class Viewer:
    city: str
    session: Session | None = None
    next_at: float = 0
    buffer: int = 0  # real-time ticks left on the loading spinner


def clock(t: float) -> str:
    tod = int(t) % DAY
    return f"{tod // 60:02d}:{tod % 60:02d}"


class Simulation:
    def __init__(self, seed: int = 20261201):
        self.rng = random.Random(seed)
        self.videos: list[Video] = starting_catalog()
        order = list(range(len(self.videos)))
        self.rng.shuffle(order)
        for rank, i in enumerate(order):
            self.videos[i].base = 1 / (rank + 1) ** 0.9
        self.vmap = {v.id: v for v in self.videos}
        self.spring_count = 0
        self.catalog_version = 0

        self.cities = [City(*spec) for spec in CITY_SPECS]
        self.city_map = {c.id: c for c in self.cities}
        for c in self.cities:
            c.taste = {v.id: math.exp(self.rng.gauss(0, 1) * 0.6) for v in self.videos}
        self.drift = {v.id: 1.0 for v in self.videos}

        self.t = START_TIME
        self.acc = 0.0
        self.paused = False
        self.speed_idx = 1
        self.sessions: list[Session] = []
        self.score = {"hit": 0, "content": 0, "health": 0, "startSum": 0.0, "n": 0}
        self.events: list[dict] = []
        self._event_id = 0
        self._reset_today()

        # Three made-up past days so our tool has something to count on day 1.
        self.history: list[preloader.DayCounts] = []
        for _ in range(3):
            day: preloader.DayCounts = {}
            for c in self.cities:
                ws = [self.weight(c, v, 0) for v in self.videos]
                tot = sum(ws)
                day[c.id] = {v.id: round(w / tot * 70 * (0.6 + 0.8 * self.rng.random())) for v, w in zip(self.videos, ws)}
            self.history.append(day)

        self.servers = {
            c.id: EdgeServer(c.id, [Slot(v) for v in self.rank(c.id)[: preloader.PLANNED_SLOTS]]) for c in self.cities
        }
        self.viewers = [Viewer(c.id, next_at=self.t + 1 + i * 2) for i, c in enumerate(self.cities)]
        self.log("plan", "Day 1, 18:00. Each server holds its 4 predicted videos plus 1 free slot.")

    # ---- helpers ---------------------------------------------------------

    @property
    def tod(self) -> int:
        return self.t % DAY

    def _reset_today(self) -> None:
        self.today: preloader.DayCounts = {c.id: {} for c in self.cities}
        self.today_requests: preloader.DayCounts = {c.id: {} for c in self.cities}

    def log(self, kind: str, text: str) -> None:
        self._event_id += 1
        self.events.insert(0, {"id": self._event_id, "kind": kind, "text": text, "time": clock(self.t)})
        del self.events[MAX_EVENTS:]

    def vname(self, vid: str) -> str:
        return self.vmap[vid].name

    def rank(self, city: str) -> list[str]:
        return preloader.rank(city, self.videos, self.history, self.t)

    # ---- who watches what ------------------------------------------------

    def weight(self, c: City, v: Video, t: float) -> float:
        if v.release is not None:
            if t < v.release:
                return 0.0
            days = (t - v.release) / DAY
            return c.taste[v.id] * (2.2 * math.exp(-days / 2.5) + 0.15)  # burst, then fade
        fav = FAVORITE_BOOST if v.film.id == c.favorite_film else 1.0
        return v.base * fav * c.taste[v.id] * self.drift[v.id]

    def pick_video(self, c: City) -> str:
        ws = [self.weight(c, v, self.t) for v in self.videos]
        return self.rng.choices(self.videos, weights=ws)[0].id

    def spawn(self, c: City, viewer_idx: int | None) -> Session:
        vid = self.pick_video(c)
        srv = self.servers[c.id]
        r = route(c.id, vid, self.servers)
        if r.outcome == "health":
            srv.last_health_miss = self.t
        if r.served_by != ORIGIN:
            self.servers[r.served_by].active += 1

        visible = viewer_idx is not None
        if visible:
            dur = 18 + self.rng.random() * 24
        elif self.rng.random() < 0.3:
            dur = 4 + self.rng.random() * 10  # quit early
        else:
            dur = 20 + self.rng.random() * 50
        start_sec = START_DELAY_SECONDS[r.src] + self.rng.random() * 0.2
        s = Session(c.id, vid, self.t, self.t + dur, r.outcome, r.served_by, r.src, start_sec, viewer_idx)
        self.sessions.append(s)

        self.today[c.id][vid] = self.today[c.id].get(vid, 0) + 1
        req = self.today_requests[c.id].get(vid, 0) + 1
        self.today_requests[c.id][vid] = req
        self.score[r.outcome] += 1
        self.score["startSum"] += start_sec
        self.score["n"] += 1

        if preloader.should_use_free_slot(r.outcome, self.tod, req):
            srv.flex = vid
            srv.copy_flash = COPY_FLASH_TICKS
            self.log("copy", f"{c.name} put {self.vname(vid)} in its free slot. It was asked for twice today.")

        if visible:
            vw = self.viewers[viewer_idx]
            vw.session = s
            vw.buffer = BUFFER_TICKS[r.src]
            if r.src == "near":
                src = f"the {c.name} server"
            elif r.src == "origin":
                src = "main storage"
            else:
                src = f"the {self.city_map[r.served_by].name} server"
            self.log(r.outcome, f"{c.name} viewer: {self.vname(vid)}, {OUTCOME_WORDS[r.outcome]}, sent from {src}.")
        return s

    # ---- our tool at night -----------------------------------------------

    def rollover(self) -> None:
        self.history.insert(0, self.today)
        del self.history[len(preloader.HISTORY_WEIGHTS):]
        self._reset_today()
        for vid in self.drift:
            self.drift[vid] = min(3.0, max(0.33, self.drift[vid] * math.exp(self.rng.gauss(0, 1) * 0.3)))
        self.log("plan", f"Day {self.t // DAY + 1} started. Yesterday's views went into the history.")

    def make_plans(self) -> None:
        self.log("plan", "Our tool counted the last 3 days of views and made a plan for each server.")
        for c in self.cities:
            plan = preloader.apply_plan(self.servers[c.id], self.rank(c.id))
            if not plan.removed:
                self.log("plan", f"{c.name}: no changes. Its 4 videos are still the top picks.")
                continue
            added = [self.vname(v) for v in plan.added] + [f"{self.vname(v)} (moved from free slot)" for v in plan.moved_from_free_slot]
            self.log("delete", f"{c.name}: delete {', '.join(self.vname(v) for v in plan.removed)}.")
            self.log("plan", f"{c.name}: copy {', '.join(added)}.")

    def process_copies(self) -> None:
        for c in self.cities:
            done = preloader.advance_copies(self.servers[c.id])
            if done:
                self.log("copy", f"{c.name}: {self.vname(done)} copied from main storage.")

    # ---- the clock -------------------------------------------------------

    def step_minute(self) -> None:
        self.t += 1
        tod = self.tod
        if tod == 0:
            self.rollover()
        if tod == preloader.PLAN_AT:
            self.make_plans()
        self.process_copies()

        keep = []
        for s in self.sessions:
            if s.end > self.t:
                keep.append(s)
                continue
            if s.served_by != ORIGIN:
                self.servers[s.served_by].active -= 1
            if s.viewer is not None:
                vw = self.viewers[s.viewer]
                if vw.session is s:
                    vw.session, vw.buffer = None, 0
                    vw.next_at = self.t + 2 + self.rng.random() * 6
        self.sessions = keep

        hour = tod // 60
        for c in self.cities:
            if self.rng.random() < BACKGROUND_PLAY_RATE * HOURLY_DEMAND[hour]:
                self.spawn(c, None)
        for i, vw in enumerate(self.viewers):
            if vw.session or self.t < vw.next_at:
                continue
            if SLEEP_FROM <= tod < SLEEP_UNTIL:
                vw.next_at = self.t - tod + SLEEP_UNTIL + self.rng.random() * 40
                continue
            self.spawn(self.city_map[vw.city], i)

    def tick(self) -> None:
        """One real-time tick (TICK_SECONDS)."""
        if self.paused:
            return
        self.acc += SPEEDS[self.speed_idx]
        while self.acc >= 1:
            self.step_minute()
            self.acc -= 1
        for vw in self.viewers:
            if vw.buffer > 0:
                vw.buffer -= 1
        for srv in self.servers.values():
            if srv.copy_flash > 0:
                srv.copy_flash -= 1

    # ---- controls --------------------------------------------------------

    def _jump_to(self, target: int, note: str) -> None:
        for _ in range(DAY + 60):
            self.step_minute()
            if self.tod == target:
                break
        for vw in self.viewers:
            vw.buffer = 0
        self.log("plan", note)

    def go_night(self) -> None:
        if NIGHT_JUMP_TO <= self.tod < SLEEP_UNTIL:
            return
        self._jump_to(NIGHT_JUMP_TO, "Jumped to 01:50. Our tool makes its plan at 02:00.")

    def go_day(self) -> None:
        if SLEEP_UNTIL <= self.tod < NIGHT_FROM:
            return
        self._jump_to(DAY_JUMP_TO, "Jumped to 07:30. The night copies are finished.")

    def release(self) -> str:
        self.spring_count += 1
        n = self.spring_count
        v = Video(f"spring-{n}", SPRING, n, release=self.t)
        self.videos.append(v)
        self.vmap[v.id] = v
        self.drift[v.id] = 1.0
        for c in self.cities:
            c.taste[v.id] = math.exp(self.rng.gauss(0, 1) * 0.4)
        self.catalog_version += 1
        self.log("release", f"New video released: {v.name}. Only main storage has it until tonight.")
        return v.id

    def set_speed(self, idx: int) -> None:
        self.speed_idx = max(0, min(len(SPEEDS) - 1, int(idx)))

    def handle(self, msg: dict) -> None:
        """Apply a command from the browser."""
        kind = msg.get("type")
        if kind == "toggle_pause":
            self.paused = not self.paused
        elif kind == "set_speed":
            self.set_speed(msg.get("speed", 1))
        elif kind == "go_day":
            self.go_day()
        elif kind == "go_night":
            self.go_night()
        elif kind == "release":
            self.release()

    # ---- what the browser draws ------------------------------------------

    def hello(self) -> dict:
        return {
            "type": "hello",
            "cities": [{"id": c.id, "name": c.name, "side": c.side, "neighbor": NEIGHBOR[c.id]} for c in self.cities],
            "speeds": list(SPEED_LABELS),
            "tickSeconds": TICK_SECONDS,
        }

    def catalog(self) -> dict:
        return {"type": "catalog", "videos": [v.to_json() for v in self.videos]}

    def snapshot(self) -> dict:
        tod = self.tod
        copies_now = sum(1 for s in self.servers.values() if s.copying_now)
        return {
            "type": "state",
            "t": self.t,
            "day": self.t // DAY + 1,
            "tod": tod,
            "isNight": tod >= NIGHT_FROM or tod < SLEEP_UNTIL,
            "phase": self.phase(),
            "paused": self.paused,
            "speedIdx": self.speed_idx,
            "servers": [self.servers[c.id].to_json(self.t, RECENT_HEALTH_MINUTES) for c in self.cities],
            "viewers": [
                {
                    "city": vw.city,
                    "buffering": vw.buffer > 0,
                    "asleep": vw.session is None and SLEEP_FROM <= tod < SLEEP_UNTIL,
                    "session": vw.session.to_json() if vw.session else None,
                }
                for vw in self.viewers
            ],
            "originVideos": len(self.videos),
            "originSending": sum(1 for s in self.sessions if s.served_by == ORIGIN) + copies_now,
            "score": {**self.score, "startSum": round(self.score["startSum"], 2)},
            "events": self.events[:6],
        }

    def phase(self) -> str:
        tod = self.tod
        if EVENING_FROM <= tod < NIGHT_FROM:
            return "Evening · busiest hours"
        if preloader.PLAN_AT <= tod < COPY_WINDOW_END:
            return "Night · copy window (02:00 to 06:00)"
        if tod >= NIGHT_FROM or tod < SLEEP_UNTIL:
            return "Night · few viewers"
        return "Daytime"
