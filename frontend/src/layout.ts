// Fixed positions on the 1440 x 900 stage, and the paths videos travel along.

import type { Side } from './types';

export const STAGE = { width: 1440, height: 900 } as const;

export const SERVER_POS: Record<string, { x: number; y: number }> = {
  accra: { x: 24, y: 80 },
  lagos: { x: 24, y: 372 },
  london: { x: 1136, y: 80 },
  newyork: { x: 1136, y: 372 },
};

const SMALL_LEFT = 392;
const SMALL_STEP = 224;
const SMALL_CENTERS = [496, 720, 944];

export const smallScreenX = (k: number) => SMALL_LEFT + k * SMALL_STEP;

/** Route target: the main screen, or the index (0..2) of a small screen. */
export type Target = 'main' | number;

function serverEdgeY(city: string) {
  return SERVER_POS[city].y + 140;
}

/** Smooth curve from a lane beside the main screen into the target screen. */
function toTarget(target: Target, side: Side, y0: number): string {
  const left = side === 'left';
  const lane = left ? 340 : 1100;
  if (target === 'main') {
    const enter = left ? 392 : 1048;
    return ` C${lane} ${y0} ${lane} 360 ${enter} 360`;
  }
  const tx = SMALL_CENTERS[target];
  const turn = left ? 400 : 1040;
  const near = left ? tx - 30 : tx + 30;
  return ` C${lane} ${y0} ${lane} 612 ${turn} 612 L${near} 612 Q${tx} 612 ${tx} 640`;
}

/** Path for a video sent from `from` (a city id or "origin") to a viewer's screen. */
export function playPath(from: string, sideOf: (city: string) => Side, target: Target, viewerSide: Side): string {
  if (from === 'origin') {
    const side = target === 'main' ? viewerSide : SMALL_CENTERS[target] <= 720 ? 'left' : 'right';
    const head = side === 'left' ? 'M720 144 Q720 160 696 160 L400 160' : 'M720 144 Q720 160 744 160 L1040 160';
    return head + toTarget(target, side, 160);
  }
  const side = sideOf(from);
  const y = serverEdgeY(from);
  return (side === 'left' ? `M304 ${y}` : `M1136 ${y}`) + toTarget(target, side, y);
}

/** Path for a night copy from main storage to a city server. */
export function copyPath(city: string, side: Side): string {
  const y = serverEdgeY(city);
  return side === 'left'
    ? `M540 112 L400 112 C340 112 350 ${y} 304 ${y}`
    : `M900 112 L1040 112 C1100 112 1090 ${y} 1136 ${y}`;
}
