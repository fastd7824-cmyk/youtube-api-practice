import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch, useTitle, fmtFull, fmtDate, fmtRange } from '../util.js';
import { Loading, ErrorBox, Movement, Sparkline } from '../components/ui.jsx';

export default function Song() {
  const { id } = useParams();
  const { data, error, loading } = useFetch(() => api.song(id), [id]);
  useTitle(data?.song.title);
  if (loading) return <div className="wrap"><Loading /></div>;
  if (error) return <div className="wrap"><ErrorBox error={error} /></div>;
  const { song, chartHistory, viewsSeries } = data;
  return (
    <div className="wrap section">
      <div className="player">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${song.youtubeVideoId}`}
          title={song.title} loading="lazy" allowFullScreen
          allow="accelerometer; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin" />
      </div>
      <h1>{song.title}</h1>
      <p className="byline"><Link to={`/artists/${song.artist.id}`}>{song.artist.name}</Link> · {song.language} · Released {fmtDate(song.publishedAt)}</p>

      <dl className="stats">
        <div><dt>Views this week</dt><dd>{fmtFull(song.weeklyViews)}</dd></div>
        <div><dt>Lifetime views</dt><dd>{fmtFull(song.lifetimeViews)}</dd></div>
        <div><dt>Likes</dt><dd>{fmtFull(song.likes)}</dd></div>
        <div><dt>Comments</dt><dd>{fmtFull(song.comments)}</dd></div>
        <div><dt>Peak position</dt><dd>{song.peakRank ? `#${song.peakRank}` : '–'}</dd></div>
        <div><dt>Weeks on chart</dt><dd>{song.weeksOnChart}</dd></div>
      </dl>
      <a className="btn" href={song.youtubeUrl} target="_blank" rel="noopener noreferrer">Open on YouTube</a>

      <h2>Views over time</h2>
      <Sparkline points={viewsSeries} />

      <h2>Chart history</h2>
      {chartHistory.length === 0 ? <p className="muted">This song has not charted yet.</p> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Week</th><th>Position</th><th>Movement</th><th>Views that week</th></tr></thead>
            <tbody>
              {chartHistory.map((h) => (
                <tr key={h.weekStart}>
                  <td>{fmtRange(h.weekStart, h.weekEnd)}</td>
                  <td>#{h.rank}</td>
                  <td><Movement movement={h.movement} delta={h.previousRank ? h.previousRank - h.rank : null} previousRank={h.previousRank} /></td>
                  <td>{fmtFull(h.weeklyViews)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
