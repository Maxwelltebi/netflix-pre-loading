# Pre-loading Simulation

A visual simulation of pre-loading: guess what each city will watch tomorrow, and copy those videos to the nearby
server at night. The design decisions are in [Pre-loading Simulation Build Document.md](Pre-loading%20Simulation%20Build%20Document.md).

- `backend/`: Python and FastAPI. Runs the simulator, servers, router and our tool, and streams state over a WebSocket.
- `frontend/`: React and TypeScript. Only draws what the backend sends.
- `scripts/make_clips.py`: cuts the Blender open movies into short clips (see [CREDITS.md](CREDITS.md)).

## Run it locally

Backend (port 8000):

```sh
cd backend
python -m venv .venv
.venv/Scripts/activate        # Windows. On macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

Frontend (port 5173; it forwards `/ws` to the backend):

```sh
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Without clip files the screens show placeholder frames in each film's color.

## Tests

```sh
cd backend && pytest
cd frontend && npm run typecheck
```

The backend tests cover the done checks in section 13 of the build document: hits, content misses with nearby and
main-storage fallback, health misses at the fourth viewer, the night copy and delete, a new release copied the next
night, the free slot, the score, and pause and speed.

## How it fits together

| Part | File |
| --- | --- |
| Simulator (clock, viewers, what they watch, how long) | `backend/app/sim/simulator.py` |
| Servers (5 slots, 3 viewers at once) | `backend/app/sim/servers.py` |
| Router (own city, then the paired city, then main storage) | `backend/app/sim/router.py` |
| Our tool (count, guess, copy, free slot) | `backend/app/sim/preloader.py` |
| Catalog (4 films x 5 clips, plus releases) | `backend/app/sim/catalog.py` |
| WebSocket endpoint | `backend/app/main.py` |
| Screen | `frontend/src/App.tsx` and `frontend/src/components/` |

Each browser connection gets its own simulation, so one visitor's controls do not change another's screen. Add
`?seed=N` to the WebSocket URL for a different run. The browser sends `toggle_pause`, `set_speed`, `go_day`,
`go_night` and `release` commands. The backend sends `hello` once, `catalog` when a video is released, and `state` ten times a second.

## Deploy

- Backend on Render or Railway: start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, root `backend/`.
  Set `ALLOWED_ORIGINS` to the frontend's address.
- Frontend on Vercel: root `frontend/`, build `npm run build`, output `dist/`. Set `VITE_WS_URL` to
  `wss://<backend host>/ws`. Clips can ship in `public/clips/` or come from a CDN via `VITE_CLIP_BASE`.
