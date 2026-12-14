import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch, useTitle, fmtFull, fmtDate } from '../util.js';
import { Loading, ErrorBox, Thumb } from '../components/ui.jsx';

export default function ArtistDetail() {
  const { id } = useParams();
  const { data, error, loading } = useFetch(() => api.artist(id), [id]);
  useTitle(data?.artist.name);
  if (loading) return <div className="wrap"><Loading /></div>;
  if (error) return <div className="wrap"><ErrorBox error={error} /></div>;
  const { artist, songs, chartHistory } = data;
  return (
    <div className="wrap section">
      <div className="profile">
        <div className="avatar big">{artist.imageUrl ? <img src={artist.imageUrl} alt="" /> : <span aria-hidden="true">{artist.name[0]}</span>}</div>
        <div><h1>{artist.name}</h1>{artist.bio && <p className="bio">{artist.bio}</p>}</div>
      </div>

      <h2>Songs</h2>
      {songs.length === 0 ? <p className="muted">No approved songs yet.</p> : (
        <ul className="chart">
          {songs.map((s) => (
            <li key={s.id} className="row row-simple">
              <Link to={`/songs/${s.id}`} className="row-thumb"><Thumb src={s.thumbnailUrl} /></Link>
              <div className="row-main">
                <Link to={`/songs/${s.id}`} className="row-title">{s.title}</Link>
                <span className="muted">{s.language} · Released {fmtDate(s.publishedAt)}</span>
              </div>
              <div className="row-views"><strong>{fmtFull(s.lifetimeViews)}</strong><span>lifetime views</span></div>
              <div className="row-move"><span className="prev">{s.bestRank ? `Peak #${s.bestRank} · ${s.chartWeeks} wk` : 'Not charted'}</span></div>
              <a className="btn-yt" href={s.youtubeUrl} target="_blank" rel="noopener noreferrer">Watch</a>
            </li>
          ))}
        </ul>
      )}

      <h2>Chart history</h2>
      {chartHistory.length === 0 ? <p className="muted">No chart entries yet.</p> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Week of</th><th>Position</th><th>Song</th><th>Views that week</th></tr></thead>
            <tbody>
              {chartHistory.map((h) => (
                <tr key={`${h.weekStart}-${h.rank}`}>
                  <td>{fmtDate(h.weekStart)}</td><td>#{h.rank}</td>
                  <td><Link to={`/songs/${h.songId}`}>{h.title}</Link></td><td>{fmtFull(h.weeklyViews)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
