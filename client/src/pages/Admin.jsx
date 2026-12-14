import { useCallback, useEffect, useState } from 'react';
import { admin, api, getToken, setToken } from '../api.js';
import { fmtDate, fmtFull, useTitle } from '../util.js';

const TABS = ['Overview', 'Artists', 'Channels', 'Videos'];

function useNotice() {
  const [notice, setNotice] = useState(null);
  const run = async (fn, okMsg) => {
    setNotice({ type: 'info', text: 'Working…' });
    try { const r = await fn(); setNotice({ type: 'ok', text: typeof okMsg === 'function' ? okMsg(r) : okMsg }); return r; }
    catch (e) { setNotice({ type: 'error', text: e.message }); if (e.status === 401) window.dispatchEvent(new Event('et10-logout')); }
  };
  const el = notice && <p className={`notice ${notice.type}`} role="status">{notice.text}</p>;
  return [run, el];
}

function Login({ onDone }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { const r = await admin.login(email, password); setToken(r.token); onDone(); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="panel narrow" onSubmit={submit}>
      <h1>Admin sign in</h1>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      {err && <p className="notice error" role="alert">{err}</p>}
      <button className="btn">Sign in</button>
    </form>
  );
}

function Overview() {
  const [s, setS] = useState(null); const [charts, setCharts] = useState([]); const [run, notice] = useNotice();
  const load = useCallback(() => { admin.get('/summary').then(setS); admin.get('/charts').then((r) => setCharts(r.items)); }, []);
  useEffect(load, [load]);
  return (
    <div>
      {s && <dl className="stats">
        <div><dt>Artists</dt><dd>{s.counts.artists}</dd></div><div><dt>Channels</dt><dd>{s.counts.channels}</dd></div>
        <div><dt>Approved videos</dt><dd>{s.counts.approved}</dd></div><div><dt>Waiting for approval</dt><dd>{s.counts.pending}</dd></div>
      </dl>}
      {s && <p className="muted">Last snapshot: {s.lastSnapshotAt ? new Date(s.lastSnapshotAt).toLocaleString('en-GB', { timeZone: 'Africa/Addis_Ababa' }) : 'never'} (Addis Ababa time)</p>}
      <div className="actions">
        <button className="btn" onClick={() => run(() => admin.post('/snapshots/run'), (r) => `Updated ${r.updated} of ${r.checked} videos.`).then(load)}>Update YouTube statistics</button>
        <button className="btn" onClick={() => run(() => admin.post('/charts/generate'), (r) => r.created ? `Chart for week of ${r.weekStart} generated.` : r.reason).then(load)}>Generate weekly chart</button>
        <button className="btn btn-ghost" onClick={() => run(() => admin.post('/channels/sync'), (r) => `Imported ${r.imported} new videos for approval.`).then(load)}>Check channels for new videos</button>
      </div>
      {notice}
      <h2>Generated charts</h2>
      <div className="table-scroll"><table><thead><tr><th>Week</th><th>Entries</th><th>Last generated</th></tr></thead>
        <tbody>{charts.map((c) => <tr key={c.id}><td>{fmtDate(c.week_start)} – {fmtDate(c.week_end)}</td><td>{c.entries}</td><td>{new Date(c.generated_at).toLocaleString('en-GB')}</td></tr>)}</tbody></table></div>
    </div>
  );
}

function Artists() {
  const [items, setItems] = useState([]); const [form, setForm] = useState({ id: null, name: '', bio: '', imageUrl: '' }); const [run, notice] = useNotice();
  const load = useCallback(() => admin.get('/artists').then((r) => setItems(r.items)), []);
  useEffect(() => { load(); }, [load]);
  const reset = () => setForm({ id: null, name: '', bio: '', imageUrl: '' });
  const save = async (e) => {
    e.preventDefault();
    const body = { name: form.name, bio: form.bio || null, imageUrl: form.imageUrl || null };
    const ok = await run(() => (form.id ? admin.put(`/artists/${form.id}`, body) : admin.post('/artists', body)), 'Artist saved.');
    if (ok) { reset(); load(); }
  };
  return (
    <div>
      <form className="panel" onSubmit={save}>
        <h2>{form.id ? 'Edit artist' : 'Add artist'}</h2>
        <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={120} /></label>
        <label>Image URL (https)<input value={form.imageUrl ?? ''} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://…" /></label>
        <label>Bio<textarea rows="3" value={form.bio ?? ''} onChange={(e) => setForm({ ...form, bio: e.target.value })} maxLength={2000} /></label>
        <div className="actions"><button className="btn">Save artist</button>{form.id && <button type="button" className="btn btn-ghost" onClick={reset}>Cancel</button>}</div>
        {notice}
      </form>
      <div className="table-scroll"><table><thead><tr><th>Name</th><th /></tr></thead><tbody>
        {items.map((a) => <tr key={a.id}><td>{a.name}</td><td className="right">
          <button className="link" onClick={() => setForm({ id: a.id, name: a.name, bio: a.bio ?? '', imageUrl: a.imageUrl ?? '' })}>Edit</button>
          <button className="link danger" onClick={() => confirm(`Delete ${a.name}?`) && run(() => admin.del(`/artists/${a.id}`), 'Artist deleted.').then(load)}>Delete</button>
        </td></tr>)}</tbody></table></div>
    </div>
  );
}

function Channels({ artists, languages }) {
  const [items, setItems] = useState([]); const [form, setForm] = useState({ channel: '', artistId: '', defaultLanguage: 'Amharic' }); const [run, notice] = useNotice();
  const load = useCallback(() => admin.get('/channels').then((r) => setItems(r.items)), []);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    const ok = await run(() => admin.post('/channels', { channel: form.channel, artistId: form.artistId || null, defaultLanguage: form.defaultLanguage }),
      (r) => `Added ${r.title}. ${r.imported} videos imported and waiting for approval.`);
    if (ok) { setForm({ ...form, channel: '' }); load(); }
  };
  return (
    <div>
      <form className="panel" onSubmit={add}>
        <h2>Add YouTube channel</h2>
        <label>Channel ID, @handle or URL<input value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} placeholder="@channelname" required /></label>
        <label>Artist (applied to imported videos)<select value={form.artistId} onChange={(e) => setForm({ ...form, artistId: e.target.value })}><option value="">Choose when approving</option>{artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label>Default language<select value={form.defaultLanguage} onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value })}>{languages.map((l) => <option key={l}>{l}</option>)}</select></label>
        <button className="btn">Add channel and import videos</button>{notice}
      </form>
      <div className="table-scroll"><table><thead><tr><th>Channel</th><th>Artist</th><th>Last synced</th><th /></tr></thead><tbody>
        {items.map((c) => <tr key={c.id}><td>{c.title ?? c.youtubeChannelId}</td><td>{c.artistName ?? '–'}</td><td>{c.lastSyncedAt ? new Date(c.lastSyncedAt).toLocaleString('en-GB') : 'never'}</td><td className="right">
          <button className="link" onClick={() => run(() => admin.post(`/channels/${c.id}/sync`), (r) => `Imported ${r.imported} new videos.`).then(load)}>Sync</button>
          <button className="link danger" onClick={() => confirm('Remove this channel? Imported videos stay.') && admin.del(`/channels/${c.id}`).then(load)}>Remove</button></td></tr>)}</tbody></table></div>
    </div>
  );
}

function Videos({ artists, languages }) {
  const [status, setStatus] = useState('pending'); const [items, setItems] = useState([]);
  const [form, setForm] = useState({ video: '', artistId: '', language: 'Amharic' }); const [run, notice] = useNotice();
  const load = useCallback(() => admin.get(`/songs?status=${status}`).then((r) => setItems(r.items)), [status]);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    const ok = await run(() => admin.post('/songs', { video: form.video, artistId: Number(form.artistId), language: form.language, approve: true }), (r) => `Added “${r.title}”.`);
    if (ok) { setForm({ ...form, video: '' }); load(); }
  };
  const update = (s, patch, msg) => run(() => admin.put(`/songs/${s.id}`, patch), msg).then(load);
  return (
    <div>
      <form className="panel" onSubmit={add}>
        <h2>Add and approve a video</h2>
        <label>YouTube URL or video ID<input value={form.video} onChange={(e) => setForm({ ...form, video: e.target.value })} required /></label>
        <label>Artist<select value={form.artistId} onChange={(e) => setForm({ ...form, artistId: e.target.value })} required><option value="">Select…</option>{artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label>Language<select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>{languages.map((l) => <option key={l}>{l}</option>)}</select></label>
        <button className="btn">Add video</button>
      </form>
      {notice}
      <div className="chips">{['pending', 'approved', 'rejected'].map((s) => <button key={s} className={status === s ? 'chip on' : 'chip'} onClick={() => setStatus(s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}</div>
      <div className="table-scroll"><table><thead><tr><th>Video</th><th>Artist</th><th>Language</th><th>Views</th><th /></tr></thead><tbody>
        {items.map((s) => <tr key={s.id}>
          <td><a href={`https://www.youtube.com/watch?v=${s.youtubeVideoId}`} target="_blank" rel="noopener noreferrer">{s.title}</a></td>
          <td><select aria-label="Artist" value={s.artistId ?? ''} onChange={(e) => update(s, { artistId: Number(e.target.value) }, 'Artist updated.')}><option value="">None</option>{artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></td>
          <td><select aria-label="Language" value={s.language} onChange={(e) => update(s, { language: e.target.value }, 'Language updated.')}>{languages.map((l) => <option key={l}>{l}</option>)}</select></td>
          <td>{fmtFull(s.views)}</td>
          <td className="right">
            {s.status !== 'approved' && <button className="link" onClick={() => update(s, { status: 'approved' }, 'Approved.')}>Approve</button>}
            {s.status !== 'rejected' && <button className="link danger" onClick={() => update(s, { status: 'rejected' }, 'Rejected.')}>Reject</button>}
            <button className="link danger" onClick={() => confirm('Delete this video and its snapshots?') && admin.del(`/songs/${s.id}`).then(load)}>Delete</button>
          </td></tr>)}
        {items.length === 0 && <tr><td colSpan="5" className="muted">Nothing here.</td></tr>}</tbody></table></div>
    </div>
  );
}

export default function Admin() {
  useTitle('Admin');
  const [authed, setAuthed] = useState(!!getToken());
  const [tab, setTab] = useState('Overview');
  const [artists, setArtists] = useState([]); const [languages, setLanguages] = useState(['Amharic']);
  useEffect(() => { const f = () => setAuthed(false); window.addEventListener('et10-logout', f); return () => window.removeEventListener('et10-logout', f); }, []);
  useEffect(() => { if (authed) { admin.get('/artists').then((r) => setArtists(r.items)).catch(() => {}); api.languages().then((r) => setLanguages(r.languages)); } }, [authed, tab]);

  if (!authed) return <div className="wrap section"><Login onDone={() => setAuthed(true)} /></div>;
  return (
    <div className="wrap section">
      <div className="section-head"><h1>Admin</h1><button className="btn btn-ghost" onClick={() => { setToken(null); setAuthed(false); }}>Sign out</button></div>
      <div className="chips" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'chip on' : 'chip'} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Overview' && <Overview />}
      {tab === 'Artists' && <Artists />}
      {tab === 'Channels' && <Channels artists={artists} languages={languages} />}
      {tab === 'Videos' && <Videos artists={artists} languages={languages} />}
    </div>
  );
}
