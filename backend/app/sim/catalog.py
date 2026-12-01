"""The video catalog: films from the Blender open movies, cut into short clips."""

from __future__ import annotations

from dataclasses import dataclass

CLIPS_PER_FILM = 5


@dataclass(frozen=True)
class Film:
    id: str
    name: str
    color: str  # placeholder frame color, shown until the clip loads


FILMS = (
    Film("bbb", "Big Buck Bunny", "#3F6B3B"),
    Film("sintel", "Sintel", "#7A4E22"),
    Film("tos", "Tears of Steel", "#2F5677"),
    Film("ed", "Elephants Dream", "#5A447A"),
)

# Films added with the "Release new video" button.
SPRING = Film("spring", "Spring", "#8A3A5C")


@dataclass
class Video:
    id: str
    film: Film
    clip: int
    base: float = 0.0  # global popularity before city taste
    release: int | None = None  # sim minute it was released; None = in the catalog from the start

    @property
    def name(self) -> str:
        return f"{self.film.name} {self.clip}"

    @property
    def file(self) -> str:
        # Releases past clip 5 reuse the same five files.
        return f"{self.film.id}-{(self.clip - 1) % CLIPS_PER_FILM + 1}.mp4"

    def to_json(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "film": self.film.id,
            "filmName": self.film.name,
            "clip": self.clip,
            "color": self.film.color,
            "file": self.file,
        }


def starting_catalog() -> list[Video]:
    return [Video(f"{f.id}-{i}", f, i) for f in FILMS for i in range(1, CLIPS_PER_FILM + 1)]
