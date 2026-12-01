// Nearby city servers. Main storage is implicit: it holds every video and never fills up.
// Mirrors backend/app/sim/servers.py.

import type { ServerState, SlotState } from '../types';

export const PLANNED_SLOTS = 4; // filled by our tool each night, plus one free slot
export const STREAM_CAPACITY = 3; // viewers one server can serve at once
export const ORIGIN = 'origin';

export type Slot = SlotState;

export class EdgeServer {
  readonly city: string;
  slots: Slot[];
  /** Video held in the free slot. */
  flex: string | null = null;
  /** Viewers being served right now. */
  active = 0;
  /** Sim minute of the last health miss. */
  lastHealthMiss = -999;
  /** Real-time ticks left on the "just copied" route. */
  copyFlash = 0;

  constructor(city: string, slots: Slot[] = []) {
    this.city = city;
    this.slots = slots;
  }

  has(video: string): boolean {
    if (this.flex === video) return true;
    return this.slots.some((s) => s.video === video && s.state === 'ready');
  }

  hasFreeStream(): boolean {
    return this.active < STREAM_CAPACITY;
  }

  get pendingCopies(): boolean {
    return this.slots.some((s) => s.state !== 'ready');
  }

  get copyingNow(): boolean {
    return this.slots.some((s) => s.state === 'copying');
  }

  toJSON(now: number, recentMinutes: number): ServerState {
    return {
      city: this.city,
      slots: this.slots.map((s) => ({ video: s.video, state: s.state, progress: Math.round(s.progress * 1000) / 1000 })),
      flex: this.flex,
      active: this.active,
      capacity: STREAM_CAPACITY,
      pending: this.pendingCopies,
      copyingNow: this.copyingNow,
      copyFlash: this.copyFlash > 0,
      recentHealthMiss: now - this.lastHealthMiss < recentMinutes,
    };
  }
}

export const readySlot = (video: string): Slot => ({ video, state: 'ready', progress: 0 });
