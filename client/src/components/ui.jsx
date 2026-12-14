import { Link } from 'react-router-dom';
import { GEEZ } from '../util.js';

export const Loading = () => <p className="state" role="status">Loading…</p>;
export const ErrorBox = ({ error }) => <p className="state error" role="alert">Could not load data: {error?.message}</p>;
export const Empty = ({ title, children }) => (
  <div className="state empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>
);

export function Thumb({ src, title, className = '' }) {
  return src
    ? <img className={`thumb ${className}`} src={src} alt="" loading="lazy" />
    : <div className={`thumb thumb-empty ${className}`} aria-hidden="true">{GEEZ[1]}</div>;
}

export function Movement({ movement, delta, previousRank }) {
  if (movement === 'new') return <span className="move new" title="New on the chart">NEW</span>;
  if (movement === 'up') return <span className="move up" title={`Up ${delta} (was #${previousRank})`}>▲ {delta}</span>;
  if (movement === 'down') return <span className="move down" title={`Down ${Math.abs(delta)} (was #${previousRank})`}>▼ {Math.abs(delta)}</span>;
  return <span className="move same" title="No change">—</span>;
}

export const SongLink = ({ song, children }) => <Link to={`/songs/${song.id}`}>{children ?? song.title}</Link>;

/** One row of the weekly chart. */
export function ChartRow({ entry, feature = false }) {
  const { rank, song, artist } = entry;
  return (
    <li className={`row ${rank === 1 ? 'row-first' : ''}`}>
      <div className="rank"><span className="rank-geez" aria-hidden="true">{GEEZ[rank]}</span><span className="rank-num">{rank}</span></div>
      <Link to={`/songs/${song.id}`} className="row-thumb"><Thumb src={song.thumbnailUrl} /></Link>
      <div className="row-main">
        <Link to={`/songs/${song.id}`} className="row-title">{song.title}</Link>
        <Link to={`/artists/${artist.id}`} className="row-artist">{artist.name}</Link>
      </div>
      <div className="row-views">
        <strong>{new Intl.NumberFormat('en').format(entry.weeklyViews)}</strong>
        <span>views this week</span>
      </div>
      <div className="row-move">
        <Movement movement={entry.movement} delta={entry.movementDelta} previousRank={entry.previousRank} />
        <span className="prev">{entry.previousRank ? `Last week #${entry.previousRank}` : 'New entry'}</span>
      </div>
      <a className="btn-yt" href={song.youtubeUrl} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${song.title} on YouTube`}>
        Watch
      </a>
    </li>
  );
}

/** Simple row list for monthly / yearly / rising charts. */
export function PeriodRow({ entry, viewsLabel, viewsValue, extra }) {
  const { rank, song, artist } = entry;
  return (
    <li className="row row-simple">
      <div className="rank"><span className="rank-geez" aria-hidden="true">{GEEZ[rank]}</span><span className="rank-num">{rank}</span></div>
      <Link to={`/songs/${song.id}`} className="row-thumb"><Thumb src={song.thumbnailUrl} /></Link>
      <div className="row-main">
        <Link to={`/songs/${song.id}`} className="row-title">{song.title}</Link>
        <Link to={`/artists/${artist.id}`} className="row-artist">{artist.name}</Link>
      </div>
      <div className="row-views"><strong>{viewsValue}</strong><span>{viewsLabel}</span></div>
      <div className="row-move">{extra}</div>
      <a className="btn-yt" href={song.youtubeUrl} target="_blank" rel="noopener noreferrer">Watch</a>
    </li>
  );
}

export function SongCard({ song }) {
  return (
    <li className="card">
      <Link to={`/songs/${song.id}`}><Thumb src={song.thumbnailUrl} className="card-thumb" /></Link>
      <div className="card-body">
        <Link to={`/songs/${song.id}`} className="row-title">{song.title}</Link>
        <Link to={`/artists/${song.artist.id}`} className="row-artist">{song.artist.name}</Link>
        <span className="muted">{song.language}</span>
      </div>
    </li>
  );
}

export function Sparkline({ points }) {
  if (points.length < 2) return <p className="muted">Not enough snapshots yet to draw a trend.</p>;
  const W = 600, H = 120, P = 6;
  const xs = points.map((_, i) => P + (i * (W - 2 * P)) / (points.length - 1));
  const min = Math.min(...points.map((p) => p.views)), max = Math.max(...points.map((p) => p.views));
  const ys = points.map((p) => H - P - ((p.views - min) / (max - min || 1)) * (H - 2 * P));
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Lifetime views over time">
      <path d={`${d} L${xs.at(-1)},${H} L${xs[0]},${H} Z`} className="spark-fill" />
      <path d={d} className="spark-line" fill="none" />
    </svg>
  );
}
