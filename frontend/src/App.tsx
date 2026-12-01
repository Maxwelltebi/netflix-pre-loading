import { useEffect, useMemo, useState } from 'react';
import { CompactHeader, Header } from './components/Header';
import { Sparkle } from './components/Icons';
import { OriginCard } from './components/OriginCard';
import { EventLog, Legend, ScorePanel } from './components/Panels';
import { RouteDots, RouteLines, type Route } from './components/Routes';
import { ServerCard } from './components/ServerCard';
import { MainScreen, SmallScreen } from './components/ViewerScreen';
import { STAGE, copyPath, playPath, smallScreenX } from './layout';
import { routeKind, routeSeconds } from './theme';
import type { City, Command, SimState, Video } from './types';
import { useSimulation, type ConnectionStatus } from './useSimulation';
import { screenView } from './views';

/** Below this width, or in portrait, the screen stacks into one scrolling column. */
const COMPACT_QUERY = '(max-width: 1099px), (orientation: portrait)';

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    onChange();
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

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

interface LayoutProps {
  state: SimState;
  speeds: string[];
  videos: Record<string, Video>;
  cityMap: Record<string, City>;
  status: ConnectionStatus;
  send: (cmd: Command) => void;
  mainIdx: number;
  smallOrder: number[];
  setMainIdx: (i: number) => void;
}

const skyClass = (state: SimState | null) => (state?.isNight ? 'sky--night' : 'sky--day');

function Offline({ status }: { status: ConnectionStatus }) {
  return status !== 'open' ? <div className="offline">Connection lost. Reconnecting…</div> : null;
}

function serverCards(p: LayoutProps, compact: boolean) {
  return p.state.servers.map((srv) => (
    <ServerCard
      key={srv.city}
      name={p.cityMap[srv.city]?.name ?? srv.city}
      pairName={p.cityMap[p.cityMap[srv.city]?.neighbor]?.name ?? ''}
      server={srv}
      videos={p.videos}
      compact={compact}
    />
  ));
}

/** Desktop and wide landscape windows: the 1440 x 900 design, scaled to fit. */
function StageLayout(p: LayoutProps) {
  const { state, cityMap, videos, mainIdx, smallOrder } = p;
  const routes = buildRoutes(state, cityMap, mainIdx, smallOrder);
  return (
    <>
      <Header state={state} speeds={p.speeds} send={p.send} />

      <div className="ground" aria-hidden="true" />
      <Sparkle size={14} x={360} y={128} />
      <Sparkle size={12} x={1066} y={600} delay={1.2} />
      <Sparkle size={16} x={1080} y={140} delay={2} />
      <Sparkle size={10} x={340} y={600} delay={0.6} />

      <RouteLines routes={routes} />
      <OriginCard videos={state.originVideos} sending={state.originSending} />
      {serverCards(p, false)}
      <MainScreen view={screenView(state.viewers[mainIdx], state.t, cityMap, videos)} />
      {smallOrder.map((i, k) => (
        <SmallScreen
          key={i}
          x={smallScreenX(k)}
          view={screenView(state.viewers[i], state.t, cityMap, videos)}
          onPick={() => p.setMainIdx(i)}
        />
      ))}
      <RouteDots routes={routes} />
      <ScorePanel score={state.score} />
      <EventLog events={state.events} />
      <Legend />
      <Offline status={p.status} />
    </>
  );
}

/** Phones, tablets and narrow windows: the same parts stacked in one scrolling column. */
function CompactLayout(p: LayoutProps) {
  const { state, cityMap, videos, mainIdx, smallOrder } = p;
  return (
    <>
      <CompactHeader state={state} speeds={p.speeds} send={p.send} />
      <main className="compact-body">
        <Offline status={p.status} />
        <OriginCard videos={state.originVideos} sending={state.originSending} />
        <MainScreen view={screenView(state.viewers[mainIdx], state.t, cityMap, videos)} showTrip />
        <div className="compact-smalls">
          {smallOrder.map((i) => (
            <SmallScreen
              key={i}
              view={screenView(state.viewers[i], state.t, cityMap, videos)}
              onPick={() => p.setMainIdx(i)}
              showTrip
            />
          ))}
        </div>
        <div className="compact-grid">{serverCards(p, true)}</div>
        <div className="compact-grid">
          <ScorePanel score={state.score} />
          <EventLog events={state.events} />
        </div>
        <Legend compact />
      </main>
    </>
  );
}

function Connecting({ status }: { status: ConnectionStatus }) {
  return (
    <div className="connecting">
      {status === 'closed' ? 'Cannot reach the simulation server. Retrying…' : 'Connecting to the simulation…'}
    </div>
  );
}

export function App() {
  const { cities, speeds, videos, state, status, send } = useSimulation();
  const [mainIdx, setMainIdx] = useState(0);
  const compact = useMediaQuery(COMPACT_QUERY);
  const scale = useStageScale();
  const cityMap = useMemo(() => Object.fromEntries(cities.map((c) => [c.id, c])), [cities]);

  const props: LayoutProps | null =
    state && cities.length > 0
      ? {
          state,
          speeds,
          videos,
          cityMap,
          status,
          send,
          mainIdx,
          setMainIdx,
          smallOrder: state.viewers.map((_, i) => i).filter((i) => i !== mainIdx),
        }
      : null;

  if (compact) {
    return (
      <div className={`compact ${skyClass(state)}`}>
        {props ? <CompactLayout {...props} /> : <Connecting status={status} />}
      </div>
    );
  }

  return (
    <div className="viewport">
      <div style={{ width: STAGE.width * scale, height: STAGE.height * scale }}>
        <div className={`stage ${skyClass(state)}`} style={{ transform: `scale(${scale})` }}>
          {props ? <StageLayout {...props} /> : <Connecting status={status} />}
        </div>
      </div>
    </div>
  );
}
