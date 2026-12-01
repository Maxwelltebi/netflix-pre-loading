"""Cut the Blender open movies into the short, light clips the screen plays.

Download the films yourself (https://studio.blender.org/films/), then run:

    python scripts/make_clips.py --bbb big_buck_bunny.mp4 --sintel sintel.mp4 \
        --tos tears_of_steel.mp4 --ed elephants_dream.mp4 --spring spring.mp4

Each film becomes five 12-second, 640px-wide, silent MP4 clips in frontend/public/clips/,
named <film>-<n>.mp4 to match the catalog (frontend/src/sim/catalog.ts, backend/app/sim/catalog.py). Needs ffmpeg and ffprobe on PATH.
Any film you leave out keeps its placeholder frame.
"""

from __future__ import annotations

import argparse
import subprocess
from pathlib import Path

CLIPS_PER_FILM = 5
CLIP_SECONDS = 12
OUT = Path(__file__).resolve().parent.parent / "frontend" / "public" / "clips"
FILMS = ("bbb", "sintel", "tos", "ed", "spring")


def duration(src: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(src)],
        check=True, capture_output=True, text=True,
    )
    return float(out.stdout.strip())


def cut(film: str, src: Path) -> None:
    total = duration(src)
    # Spread the clips evenly, skipping the opening titles and end credits.
    usable_start, usable_end = total * 0.08, total * 0.85
    step = (usable_end - usable_start) / CLIPS_PER_FILM
    for i in range(CLIPS_PER_FILM):
        start = usable_start + i * step
        dest = OUT / f"{film}-{i + 1}.mp4"
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error", "-ss", f"{start:.2f}", "-i", str(src), "-t", str(CLIP_SECONDS),
                "-vf", "scale=640:-2", "-an", "-c:v", "libx264", "-crf", "28", "-preset", "slow",
                "-movflags", "+faststart", str(dest),
            ],
            check=True,
        )
        print(f"wrote {dest.relative_to(OUT.parent.parent.parent)}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for film in FILMS:
        parser.add_argument(f"--{film}", type=Path, help=f"source file for {film}")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    given = [(f, getattr(args, f)) for f in FILMS if getattr(args, f)]
    if not given:
        parser.error("give at least one source film")
    for film, src in given:
        cut(film, src)


if __name__ == "__main__":
    main()
