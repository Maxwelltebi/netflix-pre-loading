<h1 align="center">Pre-loading Simulation</h1>

<h3 align="center">A visual simulation of predicting what each city will watch and copying it nearby at night</h3>

<p align="center">
  Watch videos travel from servers to viewers, see where misses come from, and watch the tool copy tomorrow's likely favorites onto each city's server overnight.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-61DAFB?style=flat&amp;logo=react&amp;logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat&amp;logo=vite&amp;logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat&amp;logo=vitest&amp;logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Python-3776AB?style=flat&amp;logo=python&amp;logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat&amp;logo=fastapi&amp;logoColor=white" alt="FastAPI" />
</p>

---

## Overview

**Pre-loading Simulation** shows how a streaming service can make videos start faster and cost less to deliver. Every night, a pre-loading tool **counts what each city watched, predicts tomorrow's favorites, and copies them onto that city's nearby server**. During the day, viewers who ask for one of those videos get it from close by; everyone else waits for it to come from further away.

The simulation runs four cities (**New York, London, Tokyo and Seoul**), each with one nearby server, plus a main storage server far away that holds every video. Viewers press play, a router picks which server sends the video, and the screen draws each trip as a glowing line: a **hit** from the nearby server, a **content miss** when the nearby server lacks the video, or a **health miss** when it has the video but is already busy.

The simulation runs entirely in the browser by default. A Python backend with the same simulation is included for when the project grows into a service that streaming companies send their real viewing logs to.

---

## Features

| Feature | What it does |
| --- | --- |
| Main and small viewer screens | One large screen follows a chosen viewer; three small screens show the others. Clicking a small screen moves that viewer to the main screen. |
| Animated video trips | Draws each video's route from server to screen, colored by where it came from. |
| Server cards | Show each city server's stored videos, copy progress, and how many viewers it is serving. Busy servers flash red. |
| Day and night | Jumps to the night copy window or to the next morning. Viewers sleep at night while the tool copies. |
| Nightly pre-loading | Counts the last 3 days of views per city, predicts the top 4 videos, copies the missing ones and deletes the rest. |
| Free slot | Each server keeps 1 slot free during the day for a video that suddenly gets popular. |
| New releases | **Release new video** adds a clip that only main storage has until the next night's copy. |
| Score panel | Counts hits, content misses and health misses, with the hit rate and average start time. |
| Event log | Explains each play, miss, copy and delete in plain words as it happens. |
| Speed control | Pause, or run time from 0.5x to 10x. At 1x a whole day takes about 2.4 minutes. |
| Phone layout | On phones and narrow windows the screen stacks into one column, with the clock, pause and day/night switch pinned to the top. |

---

## Tech Stack

| Concern | Technology | Purpose |
| --- | --- | --- |
| Language | TypeScript | Screen and in-browser simulation |
| Interface | React | Screens, server cards, panels and controls |
| Animation | SVG and CSS | Route lines, moving dots, copy progress and flashing servers |
| Build tool | Vite | Development server and static production build |
| Tests | Vitest | Simulation tests in the browser version |
| Backend language | Python | Server version of the simulation |
| Backend framework | FastAPI and Uvicorn | WebSocket endpoint that streams the simulation |
| Backend tests | pytest | Simulation tests in the server version |
| Clips | ffmpeg | Cutting the Blender open movies into short clips |

Frontend dependencies are locked in [frontend/package-lock.json](frontend/package-lock.json). Backend dependencies in [backend/requirements.txt](backend/requirements.txt) set minimum versions only.

---

## Project Structure

```text
netflix-pre-loading/
├── frontend/
│   ├── src/
│   │   ├── sim/                  # In-browser simulation
│   │   │   ├── simulator.ts      # Clock, viewers, what they watch, controls
│   │   │   ├── router.ts         # Picks which server sends each video
│   │   │   ├── preloader.ts      # Counts, predicts and copies at night
│   │   │   ├── servers.ts        # Storage slots and viewer limits
│   │   │   ├── catalog.ts        # Films and clips
│   │   │   ├── random.ts         # Seeded random numbers
│   │   │   └── simulator.test.ts # Simulation tests
│   │   ├── components/           # Header, screens, server cards, routes, trip lines, panels
│   │   ├── connection.ts         # Runs the simulation locally or connects to the backend
│   │   ├── useSimulation.ts      # React hook that holds the latest state
│   │   ├── types.ts              # Messages shared by both simulations
│   │   ├── views.ts              # Turns state into what each screen shows
│   │   ├── layout.ts             # Positions and route paths on the stage
│   │   ├── theme.ts              # Colors and labels
│   │   ├── styles.css            # All styling
│   │   ├── App.tsx               # Stage layout
│   │   └── main.tsx              # Entry point
│   ├── public/clips/             # Video clips (generated, not committed)
│   ├── .env.example              # Optional settings
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── app/
│   │   ├── sim/                  # Server simulation, file for file with frontend/src/sim/
│   │   └── main.py               # FastAPI app and WebSocket endpoint
│   ├── tests/test_sim.py         # Simulation tests
│   ├── requirements.txt
│   └── requirements-dev.txt
├── scripts/make_clips.py         # Cuts the open movies into clips
├── CREDITS.md                    # Film credits and licenses
└── README.md
```

---

## Quick Start

### Prerequisites

- Node.js and npm. The project was developed with Node 24; no minimum version is specified.
- Git to clone the repository.
- Python and pip only if you want to run the backend. It was developed with Python 3.12.

### 1. Clone the repository

```bash
git clone https://github.com/Maxwelltebi/netflix-pre-loading.git
cd netflix-pre-loading
```

### 2. Install dependencies

```bash
cd frontend
npm install
```

### 3. Launch the application

```bash
npm run dev
```

Open http://localhost:5173. The simulation starts at 18:00 on day 1 and runs immediately; no backend is needed.

### 4. (Optional) Add the video clips

Without clips, each screen shows a placeholder frame in its film's color. To play real clips, download the films from the [Blender Studio](https://studio.blender.org/films/), install ffmpeg, and run from the repository root:

```bash
python scripts/make_clips.py --bbb big_buck_bunny.mp4 --sintel sintel.mp4 --tos tears_of_steel.mp4 --ed elephants_dream.mp4 --spring spring.mp4
```

Each film becomes five 12-second, silent, 640px-wide clips in `frontend/public/clips/`. Any film you leave out keeps its placeholder.

---

## How It Works

### The simulation

Time moves in sim minutes. At 1x speed, one sim minute passes every 0.1 seconds. Each minute, the simulator:

1. Ends any finished viewing sessions and frees their server slots.
2. Starts new plays from hidden background viewers in every city, more in the evening and fewer at night, so servers can get busy.
3. Starts a new video for each on-screen viewer who is awake and not watching.
4. Advances any night copies.

What a viewer picks is weighted: a few videos are very popular and most are watched rarely, each city has a favorite film, popularity drifts from day to day, and a new release gets a burst of views that fades over a few days. Some viewers finish a video and some quit early.

### The router

When a viewer presses play, the router checks the viewer's own city server first. If that fails, it tries the paired city (New York with London, Tokyo with Seoul), then main storage.

| Situation | Outcome | Sent from | Modeled start time |
| --- | --- | --- | --- |
| City server has the video and a free stream | Hit | City server | 0.3 s |
| City server lacks the video | Content miss | Paired city if it can, else main storage | 0.9 s or 2.6 s |
| City server has the video but serves 3 viewers already | Health miss | Paired city if it can, else main storage | 0.9 s or 2.6 s |

### Nightly pre-loading

At 02:00 the tool plans each server in three steps:

| Step | What happens |
| --- | --- |
| Count | Adds up each video's views in that city over the last 3 days, with weights of 1, 0.5 and 0.25 so recent days count most. |
| Guess | Ranks the videos for tomorrow. Releases less than 2 days old are ranked first, since they have no past views yet. |
| Copy | Keeps the top 4, deletes the rest, and copies the missing ones from main storage, one at a time, 40 sim minutes each. |

During the day, if a video missing from a city's server is requested there twice, the server stores it in its free slot. That night the slot is cleared, and if the video made the top 4 it moves into a planned slot without a new copy.

### Where the simulation runs

The screen only draws. It receives three kinds of messages (`hello` once, `catalog` when a video is released, and `state` ten times a second) and sends five commands (`toggle_pause`, `set_speed`, `go_day`, `go_night`, `release`). [frontend/src/connection.ts](frontend/src/connection.ts) decides who answers:

| Mode | Runs in | Needs |
| --- | --- | --- |
| Local (default) | The browser tab, [frontend/src/sim/](frontend/src/sim/) | Nothing beyond the static site |
| Remote | The Python backend, [backend/app/sim/](backend/app/sim/), over a WebSocket | The backend running on a host that keeps a process alive |

Both simulations produce the same messages, so switching between them is a setting rather than a code change.

---

## Results and Limitations

- **Modeled, not measured:** Start times and the hit, miss and copy behavior come from the simulation's rules, not from a real network or real viewing logs.
- **Placeholder frames:** Screens show colored placeholders until the clips are generated. The clips are not committed to the repository.
- **Two copies of the simulation:** The browser and backend versions must be changed together until the backend takes over. Each has its own tests for the same checks.
- **Runs differ between versions:** The two versions use different random number generators, so the same seed gives a different run in each.
- **Two layouts:** Wide landscape windows get the 1440 × 900 design scaled to fit. Windows under 1100px wide, and any portrait screen, get a single scrolling column where each video trip is drawn as a short track on its screen instead of a line across the page.
- **No saved state:** Each page load starts a new simulation. Closing the tab loses the run.
- **Time jumps run at once:** Switching to day or night simulates the skipped hours immediately, which can take a moment at the busiest times.
- **Backend origin check:** `ALLOWED_ORIGINS` applies to the backend's HTTP routes only. The WebSocket endpoint does not check where a connection comes from.

---

## Usage

1. Watch the main screen and the three small screens. Each badge says whether that viewer got a hit or a miss, and the footer says which server sent the video.
2. Click a small screen to follow that viewer on the main screen.
3. Use the speed slider to move time faster or slower, or pause.
4. Select **Night** to jump to 01:50, just before the tool plans at 02:00, then watch the server cards copy and delete videos.
5. Select **Release new video**, then switch to night and watch the tool copy it to every server.
6. Select **Day** to jump to 07:30 and see how the new plan scores.

The violet band on the clock bar marks the copy window, 02:00 to 06:00.

---

## Configuration

All settings are optional. Copy [frontend/.env.example](frontend/.env.example) to `frontend/.env` to set them.

| Setting | Where | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_SIM_MODE` | Frontend | `local` | `remote` sends the screen to the backend instead of running the simulation in the browser |
| `VITE_WS_URL` | Frontend | `/ws` on the same host | Backend WebSocket address in remote mode, for example `wss://<backend host>/ws` |
| `VITE_CLIP_BASE` | Frontend | `/clips/` | Where clip files are served from, such as a CDN |
| `ALLOWED_ORIGINS` | Backend | `*` | Comma-separated origins allowed to call the backend's HTTP routes |
| `?seed=N` | Page address (local) or WebSocket address (remote) | `20261201` | Replays a specific run |

In development, the Vite server forwards `/ws` to the backend on port 8000 and strips cookies on the way, since a browser's `localhost` cookies from other projects can exceed the backend's header limit.

---

## Development

Run the tests and type check from `frontend/`:

```bash
npm test
npm run typecheck
```

To run against the backend, start it from `backend/`:

**Windows PowerShell:**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

**macOS / Linux:**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

Then start the frontend in remote mode:

```bash
VITE_SIM_MODE=remote npm run dev              # macOS / Linux
$env:VITE_SIM_MODE="remote"; npm run dev      # Windows PowerShell
```

Run the backend tests with `pytest` from `backend/`.

Both test suites check the same behavior: hits, content misses with paired-city and main-storage fallback, a health miss for the fourth viewer in one city, the night copy and delete, a new release copied the next night, the free slot, the score, and pause and speed. A change to how the simulation behaves goes into both versions with its test.

To deploy the site, import the repository into Vercel with `frontend` as the root directory. Vercel detects Vite and builds to `dist/`; no environment variables are needed in local mode. The project is not deployed yet.

---

## Acknowledgements

- The Blender Foundation open movies (Big Buck Bunny, Sintel, Tears of Steel, Elephants Dream and Spring) for the video clips. Credits and licenses are in [CREDITS.md](CREDITS.md).
- Plus Jakarta Sans and Outfit from Google Fonts.
- React, Vite, Vitest, FastAPI and Uvicorn for the interface, build, tests and server.

## License

The repository does not include a license file yet. The video clips are licensed separately under Creative Commons Attribution licenses; see [CREDITS.md](CREDITS.md).
