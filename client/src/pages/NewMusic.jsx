import { useState } from 'react';
import { api } from '../api.js';
import { useFetch, useTitle } from '../util.js';
import { Loading, ErrorBox, Empty, SongCard } from '../components/ui.jsx';
import { fmtDate } from '../util.js';

export default function NewMusic() {
  useTitle('New music');
  const [language, setLanguage] = useState('');
  const { data, error, loading } = useFetch(() => api.newMusic(language), [language]);
  return (
    <div className="wrap section">
      <div className="section-head"><h1>New music</h1></div>
      {data && (
        <div className="chips" role="group" aria-label="Filter by language">
          <button className={!language ? 'chip on' : 'chip'} onClick={() => setLanguage('')}>All languages</button>
          {data.languages.map((l) => (
            <button key={l.language} className={language === l.language ? 'chip on' : 'chip'} onClick={() => setLanguage(l.language)}>
              {l.language} <small>{l.count}</small>
            </button>
          ))}
        </div>
      )}
      {loading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && data.items.length === 0 && <Empty title="Nothing here yet">No approved releases match this language.</Empty>}
      {data && (
        <ul className="grid">
          {data.items.map((s) => (
            <SongCard key={s.id} song={{ ...s, language: `${s.language} · ${fmtDate(s.publishedAt)}` }} />
          ))}
        </ul>
      )}
    </div>
  );
}
