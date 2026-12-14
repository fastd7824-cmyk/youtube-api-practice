import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch, useTitle, fmtCompact } from '../util.js';
import { Loading, ErrorBox, Empty } from '../components/ui.jsx';

export default function Artists() {
  useTitle('Artists');
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const { data, error, loading } = useFetch(() => api.artists(term), [term]);
  return (
    <div className="wrap section">
      <div className="section-head">
        <h1>Artists</h1>
        <input className="filter" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name" aria-label="Filter artists by name" />
      </div>
      {loading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && data.items.length === 0 && <Empty title="No artists found" />}
      {data && (
        <ul className="grid artists">
          {data.items.map((a) => (
            <li key={a.id} className="card artist-card">
              <Link to={`/artists/${a.id}`} className="avatar">
                {a.imageUrl ? <img src={a.imageUrl} alt="" loading="lazy" /> : <span aria-hidden="true">{a.name[0]}</span>}
              </Link>
              <div className="card-body">
                <Link to={`/artists/${a.id}`} className="row-title">{a.name}</Link>
                <span className="muted">{a.songCount} {a.songCount === 1 ? 'song' : 'songs'} · {fmtCompact(a.totalViews)} views</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
