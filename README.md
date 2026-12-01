# Pre-loading Simulation

A visual simulation of pre-loading: guess what each city will watch tomorrow, and copy those videos to the nearby
server at night.

- `frontend/`: React and TypeScript. Draws the screen, and by default also runs the simulation in the browser.
- `backend/`: Python and FastAPI. The same simulation as a server that streams over a WebSocket. Not used by
  default; kept for when the backend becomes the real product.
- `scripts/make_clips.py`: cuts the Blender open movies into short clips (see [CREDITS.md](CREDITS.md)).

## Where the simulation runs

The screen talks to the simulation through one set of messages (`frontend/src/types.ts`), so where it runs is a
setting, not a code change (`frontend/src/connection.ts`):

| Mode | Setting | Runs in | Needs |
| --- | --- | --- | --- |
| Local (default) | none | the browser tab, `frontend/src/sim/` | nothing but the static site |
| Remote | `VITE_SIM_MODE=remote` | the Python backend, `backend/app/sim/` | the backend running |

The two simulations are ports of each other, file for file:

| Part | Browser | Backend |
| --- | --- | --- |
| Simulator (clock, viewers, what they watch, how long) | `src/sim/simulator.ts` | `app/sim/simulator.py` |
| Servers (5 slots, 3 viewers at once) | `src/sim/servers.ts` | `app/sim/servers.py` |
| Router (own city, then the paired city, then main storage) | `src/sim/router.ts` | `app/sim/router.py` |
| Our tool (count, guess, copy, free slot) | `src/sim/preloader.ts` | `app/sim/preloader.py` |
| Catalog (4 films x 5 clips, plus releases) | `src/sim/catalog.ts` | `app/sim/catalog.py` |
| Tests (the build doc's done checks) | `src/sim/simulator.test.ts` | `tests/test_sim.py` |

A change to how the simulation behaves goes in both, with its test. They use different random number generators,
so the same seed gives a different run in each. Add `?seed=N` to the page address (local) or the WebSocket address
(remote) to replay a run.

## Run it locally

```sh
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Without clip files the screens show placeholder frames in each film's color.

To run against the backend instead, start it on port 8000 and set the mode:

```sh
cd backend
python -m venv .venv
.venv/Scripts/activate        # Windows. On macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

```sh
cd frontend
VITE_SIM_MODE=remote npm run dev    # PowerShell: $env:VITE_SIM_MODE="remote"; npm run dev
```

## Tests

```sh
cd frontend && npm test && npm run typecheck
cd backend && pytest
```

Both suites cover the done checks in section 13 of the build document: hits, content misses with nearby and
main-storage fallback, health misses at the fourth viewer, the night copy and delete, a new release copied the next
night, the free slot, the score, and pause and speed.

## Deploy

Vercel, as a static site: set the project's root directory to `frontend/`. Vercel detects Vite and runs
`npm run build` into `dist/`. No environment variables are needed in local mode. Clips can ship in
`public/clips/` or come from a CDN via `VITE_CLIP_BASE`.

When the backend is ready to take over, deploy it on a host that keeps a process running (WebSockets need one;
serverless functions will not work), then set `VITE_SIM_MODE=remote` and `VITE_WS_URL=wss://<backend host>/ws` in
Vercel and set `ALLOWED_ORIGINS` on the backend to the site's address.

## Backend protocol

The browser sends `toggle_pause`, `set_speed`, `go_day`, `go_night` and `release` commands. The simulation sends
`hello` once, `catalog` when a video is released, and `state` ten times a second. In remote mode each WebSocket
connection gets its own simulation.
