import { useCallback, useEffect, useRef, useState } from 'react';
import { connect, type Connection, type ConnectionStatus } from './connection';
import type { City, Command, SimState, Video } from './types';

export type { ConnectionStatus };

/** Runs or connects to the simulation (see connection.ts) and keeps the latest state. */
export function useSimulation() {
  const [cities, setCities] = useState<City[]>([]);
  const [speeds, setSpeeds] = useState<string[]>([]);
  const [videos, setVideos] = useState<Record<string, Video>>({});
  const [state, setState] = useState<SimState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const conn = useRef<Connection | null>(null);

  useEffect(() => {
    const c = connect({
      onStatus: setStatus,
      onMessage: (msg) => {
        if (msg.type === 'hello') {
          setCities(msg.cities);
          setSpeeds(msg.speeds);
        } else if (msg.type === 'catalog') {
          setVideos(Object.fromEntries(msg.videos.map((v) => [v.id, v])));
        } else {
          setState(msg);
        }
      },
    });
    conn.current = c;
    return () => {
      c.close();
      conn.current = null;
    };
  }, []);

  const send = useCallback((cmd: Command) => conn.current?.send(cmd), []);

  return { cities, speeds, videos, state, status, send };
}
