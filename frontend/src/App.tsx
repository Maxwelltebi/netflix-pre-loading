import { useEffect, useMemo, useState } from 'react';
import { Header } from './components/Header';
import { Sparkle } from './components/Icons';
import { OriginCard } from './components/OriginCard';
import { EventLog, Legend, ScorePanel } from './components/Panels';
import { RouteDots, RouteLines, type Route } from './components/Routes';
import { ServerCard } from './components/ServerCard';
import { MainScreen, SmallScreen } from './components/ViewerScreen';
import { STAGE, copyPath, playPath, smallScreenX } from './layout';
import { routeKind, routeSeconds } from './theme';
import type { City, SimState } from './types';
import { useSimulation } from './useSimulation';
import { screenView } from './views';

/** Scale the fixed 1440 x 900 design to fit the window. */
function useStageScale() {
  const fit = () => Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height);
  const [scale, setScale] = useState(fit);
  useEffect(() => {
    const onResize = () => setScale(fit());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return scale;
}

function buildRoutes(state: SimState, cityMap: Record<string, City>, mainIdx: number, smallOrder: number[]): Route[] {
  const sideOf = (id: string) => cityMap[id]?.side ?? 'left';
  const routes: Route[] = [];
  state.viewers.forEach((vw, i) => {
    const s = vw.session;
    if (!s) return;
    const target = i === mainIdx ? 'main' : smallOrder.indexOf(i);
    const kind = routeKind[s.src];
    routes.push({
      key: `viewer-${i}`,
      d: playPath(s.src === 'origin' ? 'origin' : s.servedBy, sideOf, target, sideOf(vw.city)),
      kind,
      seconds: routeSeconds[kind],
    });
  });
  state.servers.forEach((srv) => {
    if (srv.copyingNow || srv.copyFlash) {
      routes.push({ key: `copy-${srv.city}`, d: copyPath(srv.city, sideOf(srv.city)), kind: 'copy', seconds: routeSeconds.copy });
    }
  });
  return routes;
}

export function App() {
  const { cities, speeds, videos, state, status, send } = useSimulation();
  const [mainIdx, setMainIdx] = useState(0);
  const scale = useStageScale();
  const cityMap = useMemo(() => Object.fromEntries(cities.map((c) => [c.id, c])), [cities]);

  const ready = state && cities.length > 0;
  const smallOrder = ready ? state.viewers.map((_, i) => i).filter((i) => i !== mainIdx) : [];
  const routes = ready ? buildRoutes(state, cityMap, mainIdx, smallOrder) : [];

  return (
    <div className="viewport">
      <div style={{ width: STAGE.width * scale, height: STAGE.height * scale }}>
        <div
          className={`stage ${state?.isNight ? 'stage--night' : 'stage--day'}`}
          style={{ transform: `scale(${scale})` }}
        >
          {!ready ? (
            <div className="connecting">
              {status === 'closed' ? 'Cannot reach the simulation server. Retrying…' : 'Connecting to the simulation…'}
            </div>
          ) : (
            <>
              <Header state={state} speeds={speeds} send={send} />

              <div className="ground" aria-hidden="true" />
              <Sparkle size={14} x={360} y={128} />
              <Sparkle size={12} x={1066} y={600} delay={1.2} />
              <Sparkle size={16} x={1080} y={140} delay={2} />
              <Sparkle size={10} x={340} y={600} delay={0.6} />

              <RouteLines routes={routes} />

              <OriginCard videos={state.originVideos} sending={state.originSending} />

              {state.servers.map((srv) => (
                <ServerCard
                  key={srv.city}
                  name={cityMap[srv.city]?.name ?? srv.city}
                  pairName={cityMap[cityMap[srv.city]?.neighbor]?.name ?? ''}
                  server={srv}
                  videos={videos}
                />
              ))}

              <MainScreen view={screenView(state.viewers[mainIdx], state.t, cityMap, videos)} />

              {smallOrder.map((i, k) => (
                <SmallScreen
                  key={i}
                  x={smallScreenX(k)}
                  view={screenView(state.viewers[i], state.t, cityMap, videos)}
                  onPick={() => setMainIdx(i)}
                />
              ))}

              <RouteDots routes={routes} />

              <ScorePanel score={state.score} />
              <EventLog events={state.events} />
              <Legend />

              {status !== 'open' && <div className="offline">Connection lost. Reconnecting…</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
