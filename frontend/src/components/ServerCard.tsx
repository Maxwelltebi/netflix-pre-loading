import { SERVER_POS } from '../layout';
import { color, routeSeconds } from '../theme';
import type { ServerState, Video } from '../types';
import { serverStatus, slotView } from '../views';
import { TripLine } from './TripLine';

interface Props {
  name: string;
  pairName: string;
  server: ServerState;
  videos: Record<string, Video>;
  /** Compact layout: the card sits in the page flow and shows night copies as a trip line. */
  compact?: boolean;
}

export function ServerCard({ name, pairName, server, videos, compact = false }: Props) {
  const pos = compact ? undefined : SERVER_POS[server.city];
  const copying = server.copyingNow || server.copyFlash;
  const status = serverStatus(server);
  const slots = [
    ...server.slots.map((s) => slotView(s, videos, false)),
    slotView(server.flex ? { video: server.flex, state: 'ready', progress: 0 } : null, videos, true),
  ];

  return (
    <section
      className={`glass server ${status.flash ? 'flash' : ''}`}
      aria-label={`${name} server`}
      style={pos && { left: pos.x, top: pos.y }}
    >
      <div className="server__title">
        <div className="server__head">
          <h2>{name}</h2>
          <span className={`badge ${status.badgeClass}`}>{status.text}</span>
        </div>
        <span className="muted-xs">Nearby server · next region: {pairName}</span>
      </div>
      {compact && copying && <TripLine kind="copy" seconds={routeSeconds.copy} from="Main storage" to={name} />}
      <span className="muted-xs">Storage · 4 planned + 1 free slot</span>
      <div className="slots">
        {slots.map((slot, i) => (
          <div key={i} className={`slot slot--${slot.variant}`}>
            <span className="slot__swatch" style={{ background: slot.color }} />
            <span className="slot__name">{slot.name}</span>
            <span className={`slot__tag ${slot.variant === 'ready' && slot.isFreeSlot ? 'slot__tag--free' : ''}`}>
              {slot.tag}
            </span>
            <span className="slot__progress" style={{ width: `${slot.pct}%` }} />
          </div>
        ))}
      </div>
      <div className="server__streams">
        <span className="muted-xs">Streaming now</span>
        {Array.from({ length: server.capacity }, (_, k) => (
          <span key={k} className="stream-dot" style={{ background: k < server.active ? color.hit : color.idleDot }} />
        ))}
        <span className="server__active">
          {server.active} of {server.capacity}
        </span>
      </div>
    </section>
  );
}
