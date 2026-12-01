// The simulator: runs the clock, creates viewers, picks what they watch, and drives the other parts.
// Mirrors backend/app/sim/simulator.py and produces the same messages the backend sends.

import type { City as CityJson, Command, EventKind, Outcome, ServerMessage, SimEvent, SimState, Source, Video } from '../types';
import { CatalogVideo, SPRING, startingCatalog } from './catalog';
import * as preloader from './preloader';
import { Rng } from './random';
import { NEIGHBOR, route } from './router';
import { EdgeServer, ORIGIN, PLANNED_SLOTS, readySlot } from './servers';

export const DAY = 1440;
const START_TIME = 18 * 60; // Day 1, 18:00
const SLEEP_FROM = 1 * 60; // on-screen viewers sleep 01:00 to 07:00
const SLEEP_UNTIL = 7 * 60;
const NIGHT_FROM = 22 * 60; // night on the clock: 22:00 to 07:00
const EVENING_FROM = 17 * 60;
const COPY_WINDOW_END = 6 * 60;
export const NIGHT_JUMP_TO = 110; // 01:50, just before the plan at 02:00
const DAY_JUMP_TO = 450; // 07:30, after the night copies

export const SPEEDS = [0.5, 1, 2, 5, 10] as const; // sim minutes per real tick
const SPEED_LABELS = ['0.5x', '1x', '2x', '5x', '10x'];
export const TICK_SECONDS = 0.1;
export const DEFAULT_SEED = 20261201;

/** Relative number of people pressing play in each hour of the day. */
const HOURLY_DEMAND = [
  0.35, 0.2, 0.1, 0.06, 0.05, 0.08, 0.2, 0.4, 0.5, 0.55, 0.6, 0.65,
  0.7, 0.65, 0.6, 0.65, 0.75, 0.9, 1.1, 1.35, 1.5, 1.45, 1.15, 0.7,
];
const BACKGROUND_PLAY_RATE = 0.06; // chance per city per sim minute, scaled by HOURLY_DEMAND

const FAVORITE_BOOST = 2.5;
const START_DELAY_SECONDS: Record<Source, number> = { near: 0.3, neighbor: 0.9, origin: 2.6 }; // modeled
const BUFFER_TICKS: Record<Source, number> = { near: 3, neighbor: 8, origin: 18 };
const COPY_FLASH_TICKS = 14;
const RECENT_HEALTH_MINUTES = 20;
const MAX_EVENTS = 30;

const OUTCOME_WORDS: Record<Outcome, string> = { hit: 'hit', content: 'content miss', health: 'health miss' };

interface City {
  id: string;
  name: string;
  side: 'left' | 'right';
  favoriteFilm: string;
  taste: Record<string, number>;
}

const CITY_SPECS: [string, string, 'left' | 'right', string][] = [
  ['newyork', 'New York', 'left', 'ed'],
  ['london', 'London', 'left', 'tos'],
  ['tokyo', 'Tokyo', 'right', 'sintel'],
  ['seoul', 'Seoul', 'right', 'bbb'],
];

export interface Session {
  city: string;
  video: string;
  start: number;
  end: number;
  outcome: Outcome;
  servedBy: string;
  src: Source;
  startSec: number;
  viewer: number | null; // index of the on-screen viewer, null for background viewers
}

interface Viewer {
  city: string;
  session: Session | null;
  nextAt: number;
  buffer: number; // real-time ticks left on the loading spinner
}

const pad = (n: number) => String(n).padStart(2, '0');

export function clock(t: number): string {
  const tod = ((Math.floor(t) % DAY) + DAY) % DAY;
  return `${pad(Math.floor(tod / 60))}:${pad(tod % 60)}`;
}

export class Simulation {
  readonly rng: Rng;
  videos: CatalogVideo[];
  vmap: Record<string, CatalogVideo>;
  cities: City[];
  cityMap: Record<string, City>;
  drift: Record<string, number>;
  servers: Record<string, EdgeServer>;
  viewers: Viewer[];
  sessions: Session[] = [];
  history: preloader.DayCounts[] = [];
  today: preloader.DayCounts = {};
  todayRequests: preloader.DayCounts = {};
  score = { hit: 0, content: 0, health: 0, startSum: 0, n: 0 };
  events: SimEvent[] = [];
  t = START_TIME;
  paused = false;
  speedIdx = 1;
  catalogVersion = 0;
  private acc = 0;
  private springCount = 0;
  private eventId = 0;

  constructor(seed: number = DEFAULT_SEED) {
    this.rng = new Rng(seed);
    this.videos = startingCatalog();
    const order = this.videos.map((_, i) => i);
    this.rng.shuffle(order);
    order.forEach((vi, rank) => {
      this.videos[vi].base = 1 / (rank + 1) ** 0.9;
    });
    this.vmap = Object.fromEntries(this.videos.map((v) => [v.id, v]));

    this.cities = CITY_SPECS.map(([id, name, side, favoriteFilm]) => ({ id, name, side, favoriteFilm, taste: {} }));
    this.cityMap = Object.fromEntries(this.cities.map((c) => [c.id, c]));
    for (const c of this.cities) {
      for (const v of this.videos) c.taste[v.id] = Math.exp(this.rng.gauss() * 0.6);
    }
    this.drift = Object.fromEntries(this.videos.map((v) => [v.id, 1]));
    this.resetToday();

    // Three made-up past days so our tool has something to count on day 1.
    for (let d = 0; d < 3; d++) {
      const day: preloader.DayCounts = {};
      for (const c of this.cities) {
        const ws = this.videos.map((v) => this.weight(c, v, 0));
        const tot = ws.reduce((a, b) => a + b, 0);
        day[c.id] = Object.fromEntries(
          this.videos.map((v, i) => [v.id, Math.round((ws[i] / tot) * 70 * (0.6 + 0.8 * this.rng.random()))]),
        );
      }
      this.history.push(day);
    }

    this.servers = Object.fromEntries(
      this.cities.map((c) => [
        c.id,
        new EdgeServer(c.id, this.rank(c.id).slice(0, PLANNED_SLOTS).map(readySlot)),
      ]),
    );
    this.viewers = this.cities.map((c, i) => ({ city: c.id, session: null, nextAt: this.t + 1 + i * 2, buffer: 0 }));
    this.log('plan', 'Day 1, 18:00. Each server holds its 4 predicted videos plus 1 free slot.');
  }

  // ---- helpers -------------------------------------------------------------

  get tod(): number {
    return this.t % DAY;
  }

  private resetToday(): void {
    this.today = Object.fromEntries(this.cities.map((c) => [c.id, {}]));
    this.todayRequests = Object.fromEntries(this.cities.map((c) => [c.id, {}]));
  }

  log(kind: EventKind, text: string): void {
    this.events.unshift({ id: ++this.eventId, kind, text, time: clock(this.t) });
    this.events.length = Math.min(this.events.length, MAX_EVENTS);
  }

  vname(id: string): string {
    return this.vmap[id].name;
  }

  rank(city: string): string[] {
    return preloader.rank(city, this.videos, this.history, this.t);
  }

  // ---- who watches what ----------------------------------------------------

  weight(c: City, v: CatalogVideo, t: number): number {
    if (v.release !== null) {
      if (t < v.release) return 0;
      const days = (t - v.release) / DAY;
      return c.taste[v.id] * (2.2 * Math.exp(-days / 2.5) + 0.15); // burst, then fade
    }
    const fav = v.film.id === c.favoriteFilm ? FAVORITE_BOOST : 1;
    return v.base * fav * c.taste[v.id] * this.drift[v.id];
  }

  pickVideo(c: City): string {
    return this.rng.weighted(this.videos, this.videos.map((v) => this.weight(c, v, this.t))).id;
  }

  spawn(c: City, viewerIdx: number | null): Session {
    const vid = this.pickVideo(c);
    const srv = this.servers[c.id];
    const r = route(c.id, vid, this.servers);
    if (r.outcome === 'health') srv.lastHealthMiss = this.t;
    if (r.servedBy !== ORIGIN) this.servers[r.servedBy].active++;

    const visible = viewerIdx !== null;
    let dur: number;
    if (visible) dur = 18 + this.rng.random() * 24;
    else if (this.rng.random() < 0.3) dur = 4 + this.rng.random() * 10; // quit early
    else dur = 20 + this.rng.random() * 50;
    const startSec = START_DELAY_SECONDS[r.src] + this.rng.random() * 0.2;
    const s: Session = {
      city: c.id, video: vid, start: this.t, end: this.t + dur, outcome: r.outcome,
      servedBy: r.servedBy, src: r.src, startSec, viewer: viewerIdx,
    };
    this.sessions.push(s);

    this.today[c.id][vid] = (this.today[c.id][vid] ?? 0) + 1;
    const req = (this.todayRequests[c.id][vid] ?? 0) + 1;
    this.todayRequests[c.id][vid] = req;
    this.score[r.outcome]++;
    this.score.startSum += startSec;
    this.score.n++;

    if (preloader.shouldUseFreeSlot(r.outcome, this.tod, req)) {
      srv.flex = vid;
      srv.copyFlash = COPY_FLASH_TICKS;
      this.log('copy', `${c.name} put ${this.vname(vid)} in its free slot. It was asked for twice today.`);
    }

    if (viewerIdx !== null) {
      const vw = this.viewers[viewerIdx];
      vw.session = s;
      vw.buffer = BUFFER_TICKS[r.src];
      const from =
        r.src === 'near' ? `the ${c.name} server` : r.src === 'origin' ? 'main storage' : `the ${this.cityMap[r.servedBy].name} server`;
      this.log(r.outcome, `${c.name} viewer: ${this.vname(vid)}, ${OUTCOME_WORDS[r.outcome]}, sent from ${from}.`);
    }
    return s;
  }

  // ---- our tool at night ---------------------------------------------------

  private rollover(): void {
    this.history.unshift(this.today);
    this.history.length = Math.min(this.history.length, preloader.HISTORY_WEIGHTS.length);
    this.resetToday();
    for (const id of Object.keys(this.drift)) {
      this.drift[id] = Math.min(3, Math.max(0.33, this.drift[id] * Math.exp(this.rng.gauss() * 0.3)));
    }
    this.log('plan', `Day ${Math.floor(this.t / DAY) + 1} started. Yesterday's views went into the history.`);
  }

  private makePlans(): void {
    this.log('plan', 'Our tool counted the last 3 days of views and made a plan for each server.');
    for (const c of this.cities) {
      const plan = preloader.applyPlan(this.servers[c.id], this.rank(c.id));
      if (plan.removed.length === 0) {
        this.log('plan', `${c.name}: no changes. Its 4 videos are still the top picks.`);
        continue;
      }
      const added = [
        ...plan.added.map((v) => this.vname(v)),
        ...plan.movedFromFreeSlot.map((v) => `${this.vname(v)} (moved from free slot)`),
      ];
      this.log('delete', `${c.name}: delete ${plan.removed.map((v) => this.vname(v)).join(', ')}.`);
      this.log('plan', `${c.name}: copy ${added.join(', ')}.`);
    }
  }

  private processCopies(): void {
    for (const c of this.cities) {
      const done = preloader.advanceCopies(this.servers[c.id]);
      if (done) this.log('copy', `${c.name}: ${this.vname(done)} copied from main storage.`);
    }
  }

  // ---- the clock -----------------------------------------------------------

  stepMinute(): void {
    this.t++;
    const tod = this.tod;
    if (tod === 0) this.rollover();
    if (tod === preloader.PLAN_AT) this.makePlans();
    this.processCopies();

    const keep: Session[] = [];
    for (const s of this.sessions) {
      if (s.end > this.t) {
        keep.push(s);
        continue;
      }
      if (s.servedBy !== ORIGIN) this.servers[s.servedBy].active--;
      if (s.viewer !== null) {
        const vw = this.viewers[s.viewer];
        if (vw.session === s) {
          vw.session = null;
          vw.buffer = 0;
          vw.nextAt = this.t + 2 + this.rng.random() * 6;
        }
      }
    }
    this.sessions = keep;

    const hour = Math.floor(tod / 60);
    for (const c of this.cities) {
      if (this.rng.random() < BACKGROUND_PLAY_RATE * HOURLY_DEMAND[hour]) this.spawn(c, null);
    }
    this.viewers.forEach((vw, i) => {
      if (vw.session || this.t < vw.nextAt) return;
      if (tod >= SLEEP_FROM && tod < SLEEP_UNTIL) {
        vw.nextAt = this.t - tod + SLEEP_UNTIL + this.rng.random() * 40;
        return;
      }
      this.spawn(this.cityMap[vw.city], i);
    });
  }

  /** One real-time tick (TICK_SECONDS). */
  tick(): void {
    if (this.paused) return;
    this.acc += SPEEDS[this.speedIdx];
    while (this.acc >= 1) {
      this.stepMinute();
      this.acc -= 1;
    }
    for (const vw of this.viewers) if (vw.buffer > 0) vw.buffer--;
    for (const srv of Object.values(this.servers)) if (srv.copyFlash > 0) srv.copyFlash--;
  }

  // ---- controls ------------------------------------------------------------

  private jumpTo(target: number, note: string): void {
    for (let i = 0; i < DAY + 60; i++) {
      this.stepMinute();
      if (this.tod === target) break;
    }
    for (const vw of this.viewers) vw.buffer = 0;
    this.log('plan', note);
  }

  goNight(): void {
    if (this.tod >= NIGHT_JUMP_TO && this.tod < SLEEP_UNTIL) return;
    this.jumpTo(NIGHT_JUMP_TO, 'Jumped to 01:50. Our tool makes its plan at 02:00.');
  }

  goDay(): void {
    if (this.tod >= SLEEP_UNTIL && this.tod < NIGHT_FROM) return;
    this.jumpTo(DAY_JUMP_TO, 'Jumped to 07:30. The night copies are finished.');
  }

  release(): string {
    const n = ++this.springCount;
    const v = new CatalogVideo(`spring-${n}`, SPRING, n, this.t);
    this.videos.push(v);
    this.vmap[v.id] = v;
    this.drift[v.id] = 1;
    for (const c of this.cities) c.taste[v.id] = Math.exp(this.rng.gauss() * 0.4);
    this.catalogVersion++;
    this.log('release', `New video released: ${v.name}. Only main storage has it until tonight.`);
    return v.id;
  }

  setSpeed(idx: number): void {
    this.speedIdx = Math.max(0, Math.min(SPEEDS.length - 1, Math.trunc(Number(idx)) || 0));
  }

  /** Apply a command from the screen. */
  handle(cmd: Command): void {
    switch (cmd.type) {
      case 'toggle_pause':
        this.paused = !this.paused;
        break;
      case 'set_speed':
        this.setSpeed(cmd.speed);
        break;
      case 'go_day':
        this.goDay();
        break;
      case 'go_night':
        this.goNight();
        break;
      case 'release':
        this.release();
        break;
    }
  }

  // ---- what the screen draws -----------------------------------------------

  hello(): Extract<ServerMessage, { type: 'hello' }> {
    const cities: CityJson[] = this.cities.map((c) => ({ id: c.id, name: c.name, side: c.side, neighbor: NEIGHBOR[c.id] }));
    return { type: 'hello', cities, speeds: [...SPEED_LABELS], tickSeconds: TICK_SECONDS };
  }

  catalog(): { type: 'catalog'; videos: Video[] } {
    return { type: 'catalog', videos: this.videos.map((v) => v.toJSON()) };
  }

  snapshot(): { type: 'state' } & SimState {
    const tod = this.tod;
    const copiesNow = Object.values(this.servers).filter((s) => s.copyingNow).length;
    return {
      type: 'state',
      t: this.t,
      day: Math.floor(this.t / DAY) + 1,
      tod,
      isNight: tod >= NIGHT_FROM || tod < SLEEP_UNTIL,
      phase: this.phase(),
      paused: this.paused,
      speedIdx: this.speedIdx,
      servers: this.cities.map((c) => this.servers[c.id].toJSON(this.t, RECENT_HEALTH_MINUTES)),
      viewers: this.viewers.map((vw) => ({
        city: vw.city,
        buffering: vw.buffer > 0,
        asleep: vw.session === null && tod >= SLEEP_FROM && tod < SLEEP_UNTIL,
        session: vw.session && {
          video: vw.session.video,
          start: vw.session.start,
          end: vw.session.end,
          outcome: vw.session.outcome,
          servedBy: vw.session.servedBy,
          src: vw.session.src,
          startSec: Math.round(vw.session.startSec * 100) / 100,
        },
      })),
      originVideos: this.videos.length,
      originSending: this.sessions.filter((s) => s.servedBy === ORIGIN).length + copiesNow,
      score: { ...this.score, startSum: Math.round(this.score.startSum * 100) / 100 },
      events: this.events.slice(0, 6),
    };
  }

  phase(): string {
    const tod = this.tod;
    if (tod >= EVENING_FROM && tod < NIGHT_FROM) return 'Evening · busiest hours';
    if (tod >= preloader.PLAN_AT && tod < COPY_WINDOW_END) return 'Night · copy window (02:00 to 06:00)';
    if (tod >= NIGHT_FROM || tod < SLEEP_UNTIL) return 'Night · few viewers';
    return 'Daytime';
  }
}
