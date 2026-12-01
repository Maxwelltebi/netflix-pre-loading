import { useState } from 'react';
import type { Video } from '../types';
import type { ScreenView } from '../views';
import { MoonIcon } from './Icons';
import { TripLine } from './TripLine';

const CLIP_BASE = (import.meta.env.VITE_CLIP_BASE as string | undefined) ?? '/clips/';

// Clip files that failed to load, so a missing file is only requested once.
const missingClips = new Set<string>();

/** Plays the real clip if its file exists; otherwise the film's color stands in as a placeholder frame. */
function Clip({ video, main }: { video: Video; main: boolean }) {
  const src = CLIP_BASE + video.file;
  const [, rerender] = useState(0);
  if (missingClips.has(src)) {
    return main ? (
      <>
        <div className="screen__drift drift" aria-hidden="true" />
        <span className="screen__placeholder-tag">Placeholder frame</span>
      </>
    ) : null;
  }
  return (
    <video
      key={src}
      className="screen__video"
      src={src}
      autoPlay
      muted
      loop
      playsInline
      aria-hidden="true"
      onError={() => {
        missingClips.add(src);
        rerender((n) => n + 1);
      }}
    />
  );
}

function Frame({ view, main }: { view: ScreenView; main: boolean }) {
  const v = view.video;
  return (
    <div className="screen__frame" style={{ background: view.mode === 'asleep' ? '#1E2638' : (v?.color ?? '#EEF2F6') }}>
      {view.mode === 'playing' && v && (
        <>
          <Clip video={v} main={main} />
          <div className="screen__shade" />
          <div className="screen__title">
            {main && <span className="screen__city">{view.city} viewer</span>}
            <span className="screen__film">{v.filmName}</span>
            <span className="screen__clip">Clip {v.clip}</span>
          </div>
          <div className="screen__progress">
            <div style={{ width: `${view.pct}%` }} />
          </div>
        </>
      )}
      {view.mode === 'playing' && view.buffering && (
        <div className="screen__buffer">
          <div className="spinner spin" />
          {main && <span>{view.bufferText}</span>}
        </div>
      )}
      {view.mode === 'asleep' &&
        (main ? (
          <div className="screen__asleep">
            <MoonIcon size={40} />
            <span className="screen__asleep-title">The {view.city} viewer is asleep</span>
            <span className="screen__asleep-sub">Few people watch at night. Our tool uses this time to copy videos.</span>
          </div>
        ) : (
          <div className="screen__asleep">
            <MoonIcon size={18} />
            Asleep
          </div>
        ))}
      {view.mode === 'idle' && (
        <div className="screen__idle">{main ? `The ${view.city} viewer is choosing a video` : 'Choosing a video'}</div>
      )}
    </div>
  );
}

export function MainScreen({ view, showTrip = false }: { view: ScreenView; showTrip?: boolean }) {
  return (
    <div className="screen screen--main" style={{ borderColor: view.frameBorder }}>
      <Frame view={view} main />
      {showTrip && view.trip && (
        <TripLine kind={view.trip.kind} seconds={view.trip.seconds} from={view.trip.from} to={`${view.city} viewer`} />
      )}
      <div className="screen__footer">
        <span className={`badge ${view.badgeClass}`}>{view.badge}</span>
        <span className="screen__src">{view.srcText}</span>
        <span className="screen__start">{view.startText}</span>
      </div>
    </div>
  );
}

interface SmallProps {
  view: ScreenView;
  /** Left edge on the desktop stage; omitted in the compact layout. */
  x?: number;
  onPick: () => void;
  showTrip?: boolean;
}

export function SmallScreen({ view, x, onPick, showTrip = false }: SmallProps) {
  return (
    <button
      type="button"
      className="screen screen--small"
      style={{ left: x, borderColor: view.frameBorder }}
      onClick={onPick}
      aria-label={`Show the ${view.city} viewer on the main screen`}
    >
      <Frame view={view} main={false} />
      {showTrip && view.trip && <TripLine kind={view.trip.kind} seconds={view.trip.seconds} />}
      <div className="screen__footer">
        <span className="screen__label">{view.city} viewer</span>
        <span className={`badge badge--sm ${view.badgeClass}`}>{view.badge}</span>
      </div>
    </button>
  );
}
