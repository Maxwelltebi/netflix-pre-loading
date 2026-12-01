import { color, eventColor } from '../theme';
import type { Score, SimEvent } from '../types';

export function ScorePanel({ score }: { score: Score }) {
  const total = score.hit + score.content + score.health;
  const share = (n: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);
  const rows = [
    { label: 'Hits', value: score.hit, color: color.hit },
    { label: 'Content misses', value: score.content, color: color.neighbor },
    { label: 'Health misses', value: score.health, color: color.origin },
  ];

  return (
    <section className="glass panel score" aria-label="Score">
      <div className="score__head">
        <h2>Score</h2>
        <span className="muted-xs">all viewers, all cities</span>
      </div>
      {rows.map((row) => (
        <div key={row.label} className="score__row">
          <span className="score__swatch" style={{ background: row.color }} />
          <span className="score__label">{row.label}</span>
          <span className="score__value">{row.value}</span>
        </div>
      ))}
      <div className="score__bar" aria-hidden="true">
        {rows.map((row) => (
          <span key={row.label} style={{ background: row.color, width: `${share(row.value)}%` }} />
        ))}
      </div>
      <div className="score__foot">
        <span>Hit rate {total ? `${Math.round((score.hit / total) * 100)}%` : 'none yet'}</span>
        <span>Avg start {score.n ? `${(score.startSum / score.n).toFixed(2)} s` : 'none yet'}</span>
      </div>
    </section>
  );
}

export function EventLog({ events }: { events: SimEvent[] }) {
  return (
    <section className="glass panel events" aria-label="Event log">
      <h2>What just happened</h2>
      <div aria-live="polite">
        {events.slice(0, 4).map((e) => (
          <div key={e.id} className="event">
            <span className="event__time">{e.time}</span>
            <span style={{ color: eventColor[e.kind] }}>{e.text}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Legend({ compact = false }: { compact?: boolean }) {
  return (
    <div className="glass legend">
      <div className="legend__keys">
        <span>
          <span className="legend__line" style={{ background: color.hit }} />
          Hit · nearby server
        </span>
        <span>
          <span className="legend__line" style={{ background: color.neighbor }} />
          Miss · sent from the next region
        </span>
        <span>
          <span className="legend__line legend__line--dashed" style={{ borderColor: color.origin }} />
          Miss · sent from main storage
        </span>
        <span>
          <span className="legend__line legend__line--dashed" style={{ borderColor: color.copy }} />
          Night copy by our tool
        </span>
      </div>
      <p>
        {compact ? 'Tap' : 'Click'} a small screen to put that viewer on the main screen. The violet band on the clock bar is the copy window
        (02:00 to 06:00). Clips: Blender Foundation open movies, CC BY (
        <a href="https://www.blender.org/about/projects/" target="_blank" rel="noreferrer">
          blender.org
        </a>
        ). Start times are modeled.
      </p>
    </div>
  );
}
