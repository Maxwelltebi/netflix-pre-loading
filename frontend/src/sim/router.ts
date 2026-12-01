// Picks which server sends a video when a viewer presses play.
// Mirrors backend/app/sim/router.py.

import type { Outcome, Source } from '../types';
import { ORIGIN, type EdgeServer } from './servers';

/** Nearby pairs: a miss tries the other city in the pair before main storage. */
export const NEIGHBOR: Record<string, string> = { newyork: 'london', london: 'newyork', tokyo: 'seoul', seoul: 'tokyo' };

export interface Route {
  outcome: Outcome;
  servedBy: string; // a city id or ORIGIN
  src: Source;
}

export function route(city: string, video: string, servers: Record<string, EdgeServer>): Route {
  const own = servers[city];
  const hasIt = own.has(video);
  if (hasIt && own.hasFreeStream()) return { outcome: 'hit', servedBy: city, src: 'near' };

  const outcome: Outcome = hasIt ? 'health' : 'content';
  const nbId = NEIGHBOR[city];
  const nb = servers[nbId];
  if (nb.has(video) && nb.hasFreeStream()) return { outcome, servedBy: nbId, src: 'neighbor' };
  return { outcome, servedBy: ORIGIN, src: 'origin' };
}
