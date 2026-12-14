// OPTIONAL: lets you explore the UI without a YouTube API key.
// Creates clearly-fake songs (video ids start with DEMO_) with synthetic snapshots
// for the last 3 weeks, then builds the weekly charts through the real chart code.
//   npm run seed:demo         -> add demo data
//   npm run seed:demo:clear   -> remove it again
import { pool } from '../db.js';
import { generateWeeklyChart } from '../services/chartService.js';
import { weekRange } from '../services/time.js';

if (process.argv.includes('--clear')) {
  const r = await pool.query(`DELETE FROM songs WHERE youtube_video_id LIKE 'DEMO\\_%'`);
  console.log(`Removed ${r.rowCount} demo songs.`);
  await pool.end();
  process.exit(0);
}

const { rows: artists } = await pool.query(`SELECT id, name FROM artists ORDER BY id LIMIT 12`);
if (artists.length < 3) { console.error('Run `npm run seed` first.'); process.exit(1); }

const langs = ['Amharic', 'Oromo', 'Tigrinya', 'Amharic'];
const wk = weekRange();
const weekStarts = [wk.start.minus({ weeks: 2 }), wk.start.minus({ weeks: 1 }), wk.start];

for (let i = 0; i < 14; i++) {
  const artist = artists[i % artists.length];
  const base = 200_000 + Math.floor(Math.random() * 3_000_000);
  const published = wk.start.minus({ weeks: 3, days: Math.floor(Math.random() * 40) });
  const { rows: [song] } = await pool.query(
    `INSERT INTO songs (title, artist_id, youtube_video_id, published_at, language, status, latest_views, stats_updated_at)
     VALUES ($1,$2,$3,$4,$5,'approved',$6,now()) ON CONFLICT (youtube_video_id) DO NOTHING RETURNING id`,
    [`Demo Song ${i + 1}`, artist.id, `DEMO_${String(i + 1).padStart(6, '0')}`, published.toJSDate(), langs[i % langs.length], base]);
  if (!song) continue;

  let views = base;
  const points = [];
  for (const ws of weekStarts) {
    const growth = Math.floor(Math.random() * 400_000);
    for (let h = 0; h <= 7 * 24; h += 6) {
      const t = ws.plus({ hours: h });
      if (t > wk.start.plus({ days: 3 })) break;         // stop in the middle of the current week
      points.push([t.toJSDate(), Math.round(views + (growth * h) / 168)]);
    }
    views += growth;
  }
  for (const [t, v] of points) {
    await pool.query(`INSERT INTO view_snapshots (song_id, views, captured_at) VALUES ($1,$2,$3)`, [song.id, v, t]);
  }
  await pool.query(`UPDATE songs SET latest_views=$2 WHERE id=$1`, [song.id, points.at(-1)[1]]);
}

for (const ws of weekStarts) console.log(await generateWeeklyChart(ws.toISODate()));
await pool.end();
