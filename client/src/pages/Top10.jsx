import { useState } from 'react';
import { api } from '../api.js';
import { useFetch, useTitle, fmtRange, fmtDate } from '../util.js';
import { Loading, ErrorBox, Empty, ChartRow } from '../components/ui.jsx';

export default function Top10() {
  useTitle('Weekly Top 10');
  const [week, setWeek] = useState(undefined);
  const { data, error, loading } = useFetch(() => api.weekly(week), [week]);
  return (
    <div className="wrap section">
      <div className="section-head">
        <div>
          <h1>Weekly Top 10</h1>
          {data?.chart && <p className="muted">{fmtRange(data.chart.weekStart, data.chart.weekEnd)} · weeks run Monday to Sunday (Addis Ababa time)</p>}
        </div>
        {data?.weeks?.length > 1 && (
          <label className="select">
            <span>Week</span>
            <select value={week ?? data.weeks[0]} onChange={(e) => setWeek(e.target.value)}>
              {data.weeks.map((w) => <option key={w} value={w}>Week of {fmtDate(w)}</option>)}
            </select>
          </label>
        )}
      </div>
      {loading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && !data.chart && <Empty title="No chart yet">Once songs have been approved and snapshots collected, the chart appears here.</Empty>}
      {data?.chart && <ol className="chart">{data.entries.map((e) => <ChartRow key={e.song.id} entry={e} />)}</ol>}
    </div>
  );
}
