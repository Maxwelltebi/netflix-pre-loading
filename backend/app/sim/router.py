"""Picks which server sends a video when a viewer presses play."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from .servers import ORIGIN, EdgeServer

Outcome = Literal["hit", "content", "health"]
Source = Literal["near", "neighbor", "origin"]

# Nearby pairs: a miss tries the other city in the pair before main storage.
NEIGHBOR = {"accra": "lagos", "lagos": "accra", "london": "newyork", "newyork": "london"}


@dataclass(frozen=True)
class Route:
    outcome: Outcome
    served_by: str  # a city id or ORIGIN
    src: Source


def route(city: str, video: str, servers: dict[str, EdgeServer]) -> Route:
    own = servers[city]
    has_it = own.has(video)
    if has_it and own.has_free_stream():
        return Route("hit", city, "near")

    outcome: Outcome = "health" if has_it else "content"
    nb_id = NEIGHBOR[city]
    nb = servers[nb_id]
    if nb.has(video) and nb.has_free_stream():
        return Route(outcome, nb_id, "neighbor")
    return Route(outcome, ORIGIN, "origin")
