// Wire format sent by the backend (backend/app/sim/simulator.py).

export type Outcome = 'hit' | 'content' | 'health';
export type Source = 'near' | 'neighbor' | 'origin';
export type Side = 'left' | 'right';

export interface City {
  id: string;
  name: string;
  side: Side;
  neighbor: string;
}

export interface Video {
  id: string;
  name: string;
  film: string;
  filmName: string;
  clip: number;
  color: string;
  file: string;
}

export interface Session {
  video: string;
  start: number;
  end: number;
  outcome: Outcome;
  servedBy: string; // city id or "origin"
  src: Source;
  startSec: number;
}

export interface ViewerState {
  city: string;
  buffering: boolean;
  asleep: boolean;
  session: Session | null;
}

export interface SlotState {
  video: string;
  state: 'ready' | 'queued' | 'copying';
  progress: number;
}

export interface ServerState {
  city: string;
  slots: SlotState[];
  flex: string | null;
  active: number;
  capacity: number;
  pending: boolean;
  copyingNow: boolean;
  copyFlash: boolean;
  recentHealthMiss: boolean;
}

export type EventKind = Outcome | 'plan' | 'copy' | 'delete' | 'release';

export interface SimEvent {
  id: number;
  kind: EventKind;
  text: string;
  time: string;
}

export interface Score {
  hit: number;
  content: number;
  health: number;
  startSum: number;
  n: number;
}

export interface SimState {
  t: number;
  day: number;
  tod: number;
  isNight: boolean;
  phase: string;
  paused: boolean;
  speedIdx: number;
  servers: ServerState[];
  viewers: ViewerState[];
  originVideos: number;
  originSending: number;
  score: Score;
  events: SimEvent[];
}

export type ServerMessage =
  | { type: 'hello'; cities: City[]; speeds: string[]; tickSeconds: number }
  | { type: 'catalog'; videos: Video[] }
  | ({ type: 'state' } & SimState);

export type Command =
  | { type: 'toggle_pause' }
  | { type: 'set_speed'; speed: number }
  | { type: 'go_day' }
  | { type: 'go_night' }
  | { type: 'release' };
