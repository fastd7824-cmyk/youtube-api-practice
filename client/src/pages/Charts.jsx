import { useMemo, useState } from 'react';
import { api } from '../api.js';
import { useFetch, useTitle, fmtFull, fmtRange } from '../util.js';
import { Loading, ErrorBox, Empty, ChartRow, PeriodRow } from '../components/ui.jsx';

const TABS = [['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly'], ['rising', 'Fastest rising']];

export default function Charts() {
  useTitle('Charts');
  const [tab, setTab] = useState('weekly');
  const now = new Date();
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
  }), []); // eslint-disable-line
  const years = [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];
  const [month, setMonth] = useState(months[0].value);
  const [year, setYear] = useState(String(years[0]));

  const { data, error, loading } = useFetch(() => ({
    weekly: () => api.weekly(), monthly: () => api.monthly(month), yearly: () => api.yearly(year), rising: () => api.rising(),
  })[tab](), [tab, month, year]);

  return (
    <div className="wrap section">
      <div className="section-head"><h1>Charts</h1></div>
      <div className="chips" role="tablist" aria-label="Chart type">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'chip on' : 'chip'} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      <div className="controls">
        {tab === 'monthly' && <label className="select"><span>Month</span><select value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select></label>}
        {tab === 'yearly' && <label className="select"><span>Year</span><select value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>}
        {data?.period && <p className="muted">{fmtRange(data.period.start, data.period.end)} · computed from stored view snapshots</p>}
        {tab === 'rising' && <p className="muted">Views in the last 7 days compared with the 7 days before.</p>}
        {tab === 'weekly' && data?.chart && <p className="muted">{fmtRange(data.chart.weekStart, data.chart.weekEnd)}</p>}
      </div>
      {loading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && data.entries.length === 0 && <Empty title="No data for this period yet" />}
      {data && data.entries.length > 0 && (
        <ol className="chart">
          {tab === 'weekly' && data.entries.map((e) => <ChartRow key={e.song.id} entry={e} />)}
          {(tab === 'monthly' || tab === 'yearly') && data.entries.map((e) => (
            <PeriodRow key={e.song.id} entry={e} viewsValue={fmtFull(e.periodViews)} viewsLabel={tab === 'monthly' ? 'views this month' : 'views this year'}
              extra={<span className="prev">{fmtFull(e.lifetimeViews)} lifetime</span>} />
          ))}
          {tab === 'rising' && data.entries.map((e) => (
            <PeriodRow key={e.song.id} entry={e} viewsValue={fmtFull(e.recentViews)} viewsLabel="views in 7 days"
              extra={<><span className="move up">▲ {fmtFull(e.growthPct)}%</span><span className="prev">{fmtFull(e.priorViews)} the week before</span></>} />
          ))}
        </ol>
      )}
    </div>
  );
}
