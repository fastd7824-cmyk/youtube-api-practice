import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch, useTitle, fmtFull } from '../util.js';
import { Loading, ErrorBox, Empty, Thumb } from '../components/ui.jsx';

export default function Search() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  useTitle(q ? `Search: ${q}` : 'Search');
  const { data, error, loading } = useFetch(() => (q.length >= 2 ? api.search(q) : Promise.resolve(null)), [q]);
  return (
    <div className="wrap section">
      <h1>{q ? `Results for “${q}”` : 'Search'}</h1>
      {q.length < 2 && <Empty title="Type at least two letters">Use the search box in the header to find songs and artists.</Empty>}
      {loading && q.length >= 2 && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && data.songs.length + data.artists.length === 0 && <Empty title="No matches">Try a different spelling or a shorter name.</Empty>}
      {data?.artists.length > 0 && (<>
        <h2>Artists</h2>
        <ul className="grid artists">
          {data.artists.map((a) => (
            <li key={a.id} className="card artist-card">
              <Link to={`/artists/${a.id}`} className="avatar">{a.imageUrl ? <img src={a.imageUrl} alt="" /> : <span aria-hidden="true">{a.name[0]}</span>}</Link>
              <div className="card-body"><Link to={`/artists/${a.id}`} className="row-title">{a.name}</Link></div>
            </li>
          ))}
        </ul>
      </>)}
      {data?.songs.length > 0 && (<>
        <h2>Songs</h2>
        <ul className="chart">
          {data.songs.map((s) => (
            <li key={s.id} className="row row-simple">
              <Link to={`/songs/${s.id}`} className="row-thumb"><Thumb src={s.thumbnailUrl} /></Link>
              <div className="row-main">
                <Link to={`/songs/${s.id}`} className="row-title">{s.title}</Link>
                <Link to={`/artists/${s.artist.id}`} className="row-artist">{s.artist.name}</Link>
              </div>
              <div className="row-views"><strong>{fmtFull(s.lifetimeViews)}</strong><span>lifetime views</span></div>
              <div className="row-move" />
              <a className="btn-yt" href={s.youtubeUrl} target="_blank" rel="noopener noreferrer">Watch</a>
            </li>
          ))}
        </ul>
      </>)}
    </div>
  );
}
