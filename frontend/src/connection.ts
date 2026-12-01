// Where the simulation runs. Both modes exchange the same messages (see types.ts), so the screen
// does not know or care which one it is talking to.
//
//   local  (default)            the simulation runs in this browser tab (src/sim/)
//   remote VITE_SIM_MODE=remote the Python backend runs it and streams over a WebSocket (backend/)

import { DEFAULT_SEED, Simulation, TICK_SECONDS } from './sim/simulator';
import type { Command, ServerMessage } from './types';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';

export interface Handlers {
  onMessage: (msg: ServerMessage) => void;
  onStatus: (status: ConnectionStatus) => void;
}

export interface Connection {
  send: (cmd: Command) => void;
  close: () => void;
}

export type SimMode = 'local' | 'remote';

export const simMode: SimMode = import.meta.env.VITE_SIM_MODE === 'remote' ? 'remote' : 'local';

/** Optional ?seed=N in the page address replays a specific run. */
function seedFromPage(): number | undefined {
  if (typeof location === 'undefined') return undefined;
  const raw = new URLSearchParams(location.search).get('seed');
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) ? n : undefined;
}

export function connectLocal({ onMessage, onStatus }: Handlers): Connection {
  const sim = new Simulation(seedFromPage() ?? DEFAULT_SEED);
  onStatus('open');
  onMessage(sim.hello());
  onMessage(sim.catalog());

  let sentCatalog = sim.catalogVersion;
  const publish = () => {
    if (sim.catalogVersion !== sentCatalog) {
      sentCatalog = sim.catalogVersion;
      onMessage(sim.catalog());
    }
    onMessage(sim.snapshot());
  };
  const timer = setInterval(() => {
    sim.tick();
    publish();
  }, TICK_SECONDS * 1000);

  return {
    send: (cmd) => {
      sim.handle(cmd);
      publish(); // show the result of a control right away
    },
    close: () => clearInterval(timer),
  };
}

function socketUrl(): string {
  const fromEnv = import.meta.env.VITE_WS_URL as string | undefined;
  if (fromEnv) return fromEnv;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

/** Connects to the backend and reconnects if the socket drops. */
export function connectRemote({ onMessage, onStatus }: Handlers): Connection {
  let socket: WebSocket | null = null;
  let stopped = false;
  let retry = 0;
  let timer: number | undefined;

  const connect = () => {
    onStatus('connecting');
    const ws = new WebSocket(socketUrl());
    socket = ws;
    ws.onopen = () => {
      retry = 0;
      onStatus('open');
    };
    ws.onmessage = (e) => onMessage(JSON.parse(e.data as string) as ServerMessage);
    ws.onclose = () => {
      if (stopped) return;
      onStatus('closed');
      timer = window.setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
    };
  };
  connect();

  return {
    send: (cmd) => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(cmd));
    },
    close: () => {
      stopped = true;
      window.clearTimeout(timer);
      socket?.close();
    },
  };
}

export const connect = simMode === 'remote' ? connectRemote : connectLocal;
