"""FastAPI app. Each WebSocket connection runs its own simulation and gets live state 10 times a second."""

from __future__ import annotations

import asyncio
import contextlib
import os

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .sim.simulator import TICK_SECONDS, Simulation

app = FastAPI(title="Pre-loading Simulation")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o],
    allow_methods=["GET"],
)


@app.get("/health")
def health() -> dict:
    return {"ok": True}


@app.websocket("/ws")
async def simulation_socket(ws: WebSocket, seed: int | None = None) -> None:
    await ws.accept()
    sim = Simulation(seed) if seed is not None else Simulation()
    await ws.send_json(sim.hello())
    await ws.send_json(sim.catalog())

    async def read_commands() -> None:
        while True:
            msg = await ws.receive_json()
            if isinstance(msg, dict):
                sim.handle(msg)

    async def run_clock() -> None:
        loop = asyncio.get_running_loop()
        next_tick = loop.time()
        sent_catalog = sim.catalog_version
        while True:
            sim.tick()
            if sim.catalog_version != sent_catalog:
                sent_catalog = sim.catalog_version
                await ws.send_json(sim.catalog())
            await ws.send_json(sim.snapshot())
            next_tick += TICK_SECONDS
            await asyncio.sleep(max(0.0, next_tick - loop.time()))

    reader = asyncio.create_task(read_commands())
    ticker = asyncio.create_task(run_clock())
    try:
        done, _ = await asyncio.wait({reader, ticker}, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            exc = task.exception()
            if exc and not isinstance(exc, WebSocketDisconnect):
                raise exc
    finally:
        for task in (reader, ticker):
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await task
