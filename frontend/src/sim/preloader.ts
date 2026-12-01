// Our tool: count recent views, guess tomorrow's top videos, copy them at night.
// Mirrors backend/app/sim/preloader.py.

import type { CatalogVideo } from './catalog';
import { PLANNED_SLOTS, type EdgeServer } from './servers';

export const PLAN_AT = 2 * 60; // 02:00, start of the copy window
export const COPY_MINUTES = 40; // sim minutes to copy one video from main storage
export const HISTORY_WEIGHTS = [1.0, 0.5, 0.25] as const; // yesterday counts most
const NEW_RELEASE_BOOST_MINUTES = 2 * 1440;
const NEW_RELEASE_BOOST = 1.2; // rank new releases above the current top video
const FREE_SLOT_FROM = 7 * 60; // the free slot is for daytime surprises
const FREE_SLOT_MIN_REQUESTS = 2;

/** city -> video -> views */
export type DayCounts = Record<string, Record<string, number>>;

/** Count and guess: video ids for one city, most likely to be watched first. */
export function rank(city: string, videos: readonly CatalogVideo[], history: readonly DayCounts[], now: number): string[] {
  const scored: { s: number; v: CatalogVideo }[] = [];
  for (const v of videos) {
    if (v.release !== null && v.release > now) continue;
    let s = 0;
    HISTORY_WEIGHTS.forEach((w, k) => {
      s += w * (history[k]?.[city]?.[v.id] ?? 0);
    });
    scored.push({ s, v });
  }
  const top = Math.max(1, ...scored.map((x) => x.s));
  for (const x of scored) {
    if (x.v.release !== null && now - x.v.release < NEW_RELEASE_BOOST_MINUTES) x.s = Math.max(x.s, top * NEW_RELEASE_BOOST);
  }
  scored.sort((a, b) => b.s - a.s); // stable: ties keep catalog order
  return scored.map((x) => x.v.id);
}

export interface Plan {
  added: string[];
  removed: string[];
  movedFromFreeSlot: string[];
}

/** Copy: queue missing top videos into the slots of videos that dropped out, and clear the free slot. */
export function applyPlan(server: EdgeServer, ranked: string[]): Plan {
  const top = ranked.slice(0, PLANNED_SLOTS);
  const current = server.slots.map((s) => s.video);
  const adds = top.filter((v) => !current.includes(v));
  const plan: Plan = { added: [], removed: [], movedFromFreeSlot: [] };
  for (const slot of server.slots) {
    if (top.includes(slot.video)) continue;
    const next = adds.shift()!;
    plan.removed.push(slot.video);
    slot.video = next;
    slot.progress = 0;
    if (server.flex === next) {
      // Already stored in the free slot: move it, no copy needed.
      slot.state = 'ready';
      server.flex = null;
      plan.movedFromFreeSlot.push(next);
    } else {
      slot.state = 'queued';
      plan.added.push(next);
    }
  }
  server.flex = null;
  return plan;
}

/** Copy one sim minute's worth. Returns the video id if a copy just finished. */
export function advanceCopies(server: EdgeServer): string | null {
  let cur = server.slots.find((s) => s.state === 'copying');
  if (!cur) {
    cur = server.slots.find((s) => s.state === 'queued');
    if (!cur) return null;
    cur.state = 'copying';
  }
  cur.progress += 1 / COPY_MINUTES;
  if (cur.progress >= 1 - 1e-9) {
    cur.state = 'ready';
    cur.progress = 0;
    return cur.video;
  }
  return null;
}

/** A video missing from the server and asked for more than once today goes in the free slot. */
export function shouldUseFreeSlot(outcome: string, timeOfDay: number, requestsToday: number): boolean {
  return outcome === 'content' && timeOfDay >= FREE_SLOT_FROM && requestsToday >= FREE_SLOT_MIN_REQUESTS;
}
