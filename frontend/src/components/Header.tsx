import type { Command, SimState } from '../types';
import { MoonIcon, PauseIcon, PlayIcon, PlusIcon, SunIcon } from './Icons';

interface Props {
  state: SimState;
  speeds: string[];
  send: (cmd: Command) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const pct = (minutes: number) => `${(minutes / 1440) * 100}%`;

function Title() {
  return (
    <div className="header__title">
      <h1>Pre-loading Simulation</h1>
      <p>Guess what each city will watch. Copy it to the nearby server at night.</p>
    </div>
  );
}

function Clock({ state }: { state: SimState }) {
  const { tod, isNight } = state;
  return (
    <div className="clock">
      <span className={`clock__icon ${isNight ? 'clock__icon--night' : 'clock__icon--day'}`}>
        {isNight ? <MoonIcon /> : <SunIcon />}
      </span>
      <div className="clock__text">
        <span className="clock__time">
          Day {state.day} · {pad(Math.floor(tod / 60))}:{pad(tod % 60)}
        </span>
        <span className="clock__phase">{state.phase}</span>
      </div>
    </div>
  );
}

/** The day as a bar: grey for night, violet for the copy window, a marker for now. */
function Timeline({ tod }: { tod: number }) {
  return (
    <div className="timeline">
      <div className="timeline__bar" aria-hidden="true">
        <div className="timeline__night" style={{ left: 0, width: pct(7 * 60) }} />
        <div className="timeline__night" style={{ left: pct(22 * 60), width: pct(2 * 60) }} />
        <div className="timeline__copy" style={{ left: pct(2 * 60), width: pct(4 * 60) }} />
        <div className="timeline__marker" style={{ left: `${Math.min(98.75, (tod / 1440) * 100)}%` }} />
      </div>
      <div className="timeline__ticks" aria-hidden="true">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
    </div>
  );
}

function PauseButton({ state, send }: Omit<Props, 'speeds'>) {
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => send({ type: 'toggle_pause' })}
      aria-label={state.paused ? 'Play the simulation' : 'Pause the simulation'}
    >
      {state.paused ? <PlayIcon size={18} /> : <PauseIcon size={18} />}
    </button>
  );
}

function SpeedControl({ state, speeds, send }: Props) {
  return (
    <label className="speed">
      <span>Speed {speeds[state.speedIdx] ?? ''}</span>
      <input
        type="range"
        min={0}
        max={Math.max(0, speeds.length - 1)}
        step={1}
        value={state.speedIdx}
        onChange={(e) => send({ type: 'set_speed', speed: Number(e.target.value) })}
      />
    </label>
  );
}

function DayNight({ state, send }: Omit<Props, 'speeds'>) {
  const { isNight } = state;
  return (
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
  );
}

function ReleaseButton({ send }: Pick<Props, 'send'>) {
  return (
    <button type="button" className="release-btn" onClick={() => send({ type: 'release' })}>
      <PlusIcon size={16} />
      Release new video
    </button>
  );
}

/** Desktop: one bar across the top of the stage. */
export function Header(props: Props) {
  return (
    <header className="header">
      <Title />
      <div className="header__clock">
        <Clock state={props.state} />
        <Timeline tod={props.state.tod} />
      </div>
      <div className="header__controls">
        <PauseButton {...props} />
        <SpeedControl {...props} />
        <DayNight {...props} />
        <ReleaseButton {...props} />
      </div>
    </header>
  );
}

/**
 * Phones and narrow windows: the title scrolls away, the clock, pause and day/night stay pinned
 * to the top, and the less-used controls sit below.
 */
export function CompactHeader(props: Props) {
  return (
    <>
      <div className="intro">
        <Title />
      </div>
      <header className="header header--compact">
        <div className="header__row">
          <Clock state={props.state} />
          <PauseButton {...props} />
          <DayNight {...props} />
        </div>
        <Timeline tod={props.state.tod} />
      </header>
      <div className="compact-controls">
        <SpeedControl {...props} />
        <ReleaseButton {...props} />
      </div>
    </>
  );
}
