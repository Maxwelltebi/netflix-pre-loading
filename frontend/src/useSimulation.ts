import { useCallback, useEffect, useRef, useState } from 'react';
import type { City, Command, ServerMessage, SimState, Video } from './types';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';

function socketUrl(): string {
  const fromEnv = import.meta.env.VITE_WS_URL as string | undefined;
  if (fromEnv) return fromEnv;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

/** Connects to the backend simulation and keeps the latest state. Reconnects if the socket drops. */
export function useSimulation() {
  const [cities, setCities] = useState<City[]>([]);
  const [speeds, setSpeeds] = useState<string[]>([]);
  const [videos, setVideos] = useState<Record<string, Video>>({});
  const [state, setState] = useState<SimState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: number | undefined;

    const connect = () => {
      setStatus('connecting');
      const ws = new WebSocket(socketUrl());
      socket.current = ws;
      ws.onopen = () => {
        retry = 0;
        setStatus('open');
      };
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data as string) as ServerMessage;
        if (msg.type === 'hello') {
          setCities(msg.cities);
          setSpeeds(msg.speeds);
        } else if (msg.type === 'catalog') {
          setVideos(Object.fromEntries(msg.videos.map((v) => [v.id, v])));
        } else {
          setState(msg);
        }
      };
      ws.onclose = () => {
        if (stopped) return;
        setStatus('closed');
        timer = window.setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
      };
    };
    connect();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket.current?.close();
    };
  }, []);

  const send = useCallback((cmd: Command) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(cmd));
  }, []);

  return { cities, speeds, videos, state, status, send };
}
