// Checks from section 13 of the build doc. Mirrors backend/tests/test_sim.py.

import { beforeEach, describe, expect, it } from 'vitest';
import { connectLocal } from '../connection';
import type { ServerMessage } from '../types';
import * as preloader from './preloader';
import { route } from './router';
import { EdgeServer, ORIGIN, STREAM_CAPACITY, readySlot } from './servers';
import { DAY, NIGHT_JUMP_TO, Simulation } from './simulator';

function serversWith(held: Record<string, string[]>): Record<string, EdgeServer> {
  const cities = ['tokyo', 'seoul', 'london', 'newyork'];
  return Object.fromEntries(cities.map((c) => [c, new EdgeServer(c, (held[c] ?? []).map(readySlot))]));
}

describe('router', () => {
  it('hits when the city server has the video', () => {
    expect(route('tokyo', 'bbb-1', serversWith({ tokyo: ['bbb-1'] }))).toEqual({ outcome: 'hit', servedBy: 'tokyo', src: 'near' });
  });

  it('serves a content miss from the paired city', () => {
    expect(route('tokyo', 'bbb-1', serversWith({ seoul: ['bbb-1'] }))).toEqual({
      outcome: 'content',
      servedBy: 'seoul',
      src: 'neighbor',
    });
  });

  it('serves a content miss from main storage when the pair lacks it', () => {
    // London has it, but London is not Tokyo's pair.
    expect(route('tokyo', 'bbb-1', serversWith({ london: ['bbb-1'] }))).toEqual({
      outcome: 'content',
      servedBy: ORIGIN,
      src: 'origin',
    });
  });

  it('gives a health miss when the city server is full', () => {
    const servers = serversWith({ tokyo: ['bbb-1'] });
    servers.tokyo.active = STREAM_CAPACITY;
    const r = route('tokyo', 'bbb-1', servers);
    expect([r.outcome, r.servedBy]).toEqual(['health', ORIGIN]);
  });

  it('does not serve a video that is still copying', () => {
    const servers = serversWith({});
    servers.tokyo.slots = [{ video: 'bbb-1', state: 'copying', progress: 0.5 }];
    expect(route('tokyo', 'bbb-1', servers).outcome).toBe('content');
  });
});

function runUntil(sim: Simulation, tod: number): void {
  for (let i = 0; i <= DAY; i++) {
    sim.stepMinute();
    if (sim.tod === tod) return;
  }
  throw new Error('time not reached');
}

describe('simulation', () => {
  let sim: Simulation;
  beforeEach(() => {
    sim = new Simulation(7);
    sim.viewers = []; // only background viewers unless a test adds its own
  });

  it('gives the fourth viewer in one city a health miss', () => {
    const vid = sim.servers.tokyo.slots[0].video;
    sim.pickVideo = () => vid;
    sim.servers.seoul.slots = []; // force main storage on a miss
    const tokyo = sim.cityMap.tokyo;
    const outcomes = [0, 1, 2, 3].map(() => sim.spawn(tokyo, null).outcome);
    expect(outcomes).toEqual(['hit', 'hit', 'hit', 'health']);
    const json = sim.snapshot().servers.find((s) => s.city === 'tokyo')!;
    expect(json.active).toBe(3);
    expect(json.recentHealthMiss).toBe(true);
  });

  it('keeps the score in step with plays', () => {
    for (let i = 0; i < 3 * 60; i++) sim.stepMinute();
    const s = sim.score;
    expect(s.n).toBeGreaterThan(0);
    expect(s.n).toBe(s.hit + s.content + s.health);
  });

  it('copies and deletes videos at night', () => {
    // Make yesterday's views point at four videos no server holds.
    const held = new Set(Object.values(sim.servers).flatMap((srv) => srv.slots.map((s) => s.video)));
    const fresh = sim.videos.map((v) => v.id).filter((id) => !held.has(id)).slice(0, 4);
    sim.goNight();
    expect(sim.tod).toBe(NIGHT_JUMP_TO);
    sim.history[0] = Object.fromEntries(sim.cities.map((c) => [c.id, Object.fromEntries(fresh.map((v) => [v, 10_000]))]));
    runUntil(sim, preloader.PLAN_AT);
    const kinds = new Set(sim.events.map((e) => e.kind));
    expect(kinds.has('plan') && kinds.has('delete')).toBe(true);
    for (const srv of Object.values(sim.servers)) {
      expect(srv.slots.map((s) => s.video).sort()).toEqual([...fresh].sort());
      expect(srv.copyingNow).toBe(true);
    }
    for (let i = 0; i < preloader.COPY_MINUTES * 4 + 1; i++) sim.stepMinute();
    for (const srv of Object.values(sim.servers)) expect(srv.slots.every((s) => s.state === 'ready')).toBe(true);
    expect(sim.events.some((e) => e.kind === 'copy' && e.text.includes('copied from main storage'))).toBe(true);
  });

  it('copies a new release to every server the next night', () => {
    const vid = sim.release();
    expect(Object.values(sim.servers).some((srv) => srv.has(vid))).toBe(false);
    runUntil(sim, preloader.PLAN_AT + preloader.COPY_MINUTES * 4 + 1);
    for (const srv of Object.values(sim.servers)) expect(srv.has(vid)).toBe(true);
  });

  it('puts a daytime surprise in the free slot', () => {
    runUntil(sim, 12 * 60);
    sim.servers.tokyo.flex = null;
    sim.todayRequests.tokyo = {};
    const held = new Set(sim.servers.tokyo.slots.map((s) => s.video));
    const vid = sim.videos.find((v) => !held.has(v.id))!.id;
    sim.pickVideo = () => vid;
    const tokyo = sim.cityMap.tokyo;
    sim.spawn(tokyo, null);
    expect(sim.servers.tokyo.flex).toBeNull();
    sim.spawn(tokyo, null);
    expect(sim.servers.tokyo.flex).toBe(vid);
  });

  it('pauses and changes speed', () => {
    const t0 = sim.t;
    sim.handle({ type: 'toggle_pause' });
    sim.tick();
    expect(sim.t).toBe(t0);
    sim.handle({ type: 'toggle_pause' });
    sim.handle({ type: 'set_speed', speed: 4 });
    sim.tick();
    expect(sim.t).toBe(t0 + 10);
  });

  it('puts on-screen viewers to sleep at night', () => {
    const s = new Simulation(3);
    s.goNight();
    runUntil(s, 3 * 60);
    expect(s.snapshot().viewers.every((v) => v.session === null && v.asleep)).toBe(true);
  });
});

describe('local connection', () => {
  it('sends hello, catalog and state, and takes commands', () => {
    const messages: ServerMessage[] = [];
    const conn = connectLocal({ onMessage: (m) => messages.push(m), onStatus: () => {} });
    conn.send({ type: 'release' });
    conn.close();
    const types = messages.map((m) => m.type);
    expect(types.slice(0, 2)).toEqual(['hello', 'catalog']);
    const catalogs = messages.filter((m) => m.type === 'catalog');
    expect(catalogs.map((m) => (m.type === 'catalog' ? m.videos.length : 0))).toEqual([20, 21]);
    expect(types).toContain('state');
  });
});
