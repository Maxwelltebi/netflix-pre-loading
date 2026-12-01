import type { Command, SimState } from '../types';
import { MoonIcon, PauseIcon, PlayIcon, PlusIcon, SunIcon } from './Icons';

interface Props {
  state: SimState;
  speeds: string[];
  send: (cmd: Command) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function Header({ state, speeds, send }: Props) {
  const { tod, isNight, paused, speedIdx } = state;
  const clockLabel = `Day ${state.day} · ${pad(Math.floor(tod / 60))}:${pad(tod % 60)}`;
  const markerLeft = Math.min(237, Math.round((tod / 1440) * 240));

  return (
    <header className="header">
      <div className="header__title">
        <h1>Pre-loading Simulation</h1>
        <p>Guess what each city will watch. Copy it to the nearby server at night.</p>
      </div>

      <div className="header__clock">
        <div className="clock">
          <span className={`clock__icon ${isNight ? 'clock__icon--night' : 'clock__icon--day'}`}>
            {isNight ? <MoonIcon /> : <SunIcon />}
          </span>
          <div className="clock__text">
            <span className="clock__time">{clockLabel}</span>
            <span className="clock__phase">{state.phase}</span>
          </div>
        </div>
        <div className="timeline">
          <div className="timeline__bar" aria-hidden="true">
            <div className="timeline__night" style={{ left: 0, width: 70 }} />
            <div className="timeline__night" style={{ left: 220, width: 20 }} />
            <div className="timeline__copy" />
            <div className="timeline__marker" style={{ left: markerLeft }} />
          </div>
          <div className="timeline__ticks" aria-hidden="true">
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>24</span>
          </div>
        </div>
      </div>

      <div className="header__controls">
        <button
          type="button"
          className="icon-btn"
          onClick={() => send({ type: 'toggle_pause' })}
          aria-label={paused ? 'Play the simulation' : 'Pause the simulation'}
        >
          {paused ? <PlayIcon size={18} /> : <PauseIcon size={18} />}
        </button>

        <label className="speed">
          <span>Speed {speeds[speedIdx] ?? ''}</span>
          <input
            type="range"
            min={0}
            max={Math.max(0, speeds.length - 1)}
            step={1}
            value={speedIdx}
            onChange={(e) => send({ type: 'set_speed', speed: Number(e.target.value) })}
          />
        </label>

        <div className="segmented" role="group" aria-label="Time of day">
          <button
            type="button"
            className={`segmented__btn ${isNight ? '' : 'segmented__btn--day'}`}
            aria-pressed={!isNight}
            onClick={() => send({ type: 'go_day' })}
          >
            Day
          </button>
          <button
            type="button"
            className={`segmented__btn ${isNight ? 'segmented__btn--night' : ''}`}
            aria-pressed={isNight}
            onClick={() => send({ type: 'go_night' })}
          >
            Night
          </button>
        </div>

        <button type="button" className="release-btn" onClick={() => send({ type: 'release' })}>
          <PlusIcon size={16} />
          Release new video
        </button>
      </div>
    </header>
  );
}
