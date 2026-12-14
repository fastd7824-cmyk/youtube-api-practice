import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch, useTitle, fmtRange, fmtFull, GEEZ } from '../util.js';
import { Loading, ErrorBox, Empty, Thumb, ChartRow, Movement } from '../components/ui.jsx';

export default function Home() {
  useTitle('');
  const { data, error, loading } = useFetch(() => api.weekly(), []);
  if (loading) return <div className="wrap"><Loading /></div>;
  if (error) return <div className="wrap"><ErrorBox error={error} /></div>;
  if (!data.chart) {
    return <div className="wrap"><Empty title="The first chart is on its way">Songs are added by an admin, then the chart is built from YouTube views. Check back soon.</Empty></div>;
  }
  const [first, ...rest] = data.entries;
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <h1>Ethiopian Top 10</h1>
            <p className="lede">The most-watched Ethiopian music on YouTube, week by week.</p>
            <p className="week">Week of {fmtRange(data.chart.weekStart, data.chart.weekEnd)}</p>
            <Link to="/top-10" className="btn">See the full chart</Link>
          </div>
          <article className="no1">
            <span className="no1-geez" aria-hidden="true">{GEEZ[1]}</span>
            <div className="no1-body">
              <p className="no1-label">Number one this week</p>
              <Link to={`/songs/${first.song.id}`} className="no1-thumb"><Thumb src={first.song.thumbnailUrl} /></Link>
              <h2><Link to={`/songs/${first.song.id}`}>{first.song.title}</Link></h2>
              <p><Link to={`/artists/${first.artist.id}`}>{first.artist.name}</Link></p>
              <p className="no1-stat"><strong>{fmtFull(first.weeklyViews)}</strong> views this week <Movement movement={first.movement} delta={first.movementDelta} previousRank={first.previousRank} /></p>
              <a className="btn btn-gold" href={first.song.youtubeUrl} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
            </div>
          </article>
        </div>
      </section>
      <section className="wrap section">
        <div className="section-head">
          <h2>This week's chart</h2>
          <Link to="/top-10">Full chart</Link>
        </div>
        <ol className="chart">{[first, ...rest].map((e) => <ChartRow key={e.song.id} entry={e} />)}</ol>
      </section>
    </>
  );
}
