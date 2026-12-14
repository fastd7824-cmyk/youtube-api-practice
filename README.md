# Ethiopian Top 10

A weekly chart of the most-watched Ethiopian music on YouTube.

```
YouTube Data API v3 → Node/Express (cron) → PostgreSQL → REST API → React (Vite)
```

The YouTube API key lives only in `server/.env`. The React app calls only `/api/...` on our backend.

## Project structure

```
ethiopian-top-10/
├── server/
│   ├── sql/schema.sql            # tables + SQL helper functions
│   ├── .env.example
│   └── src/
│       ├── index.js              # Express app (Helmet, CORS, rate limits, static client)
│       ├── config.js, db.js, errors.js
│       ├── middleware/           # auth (JWT), validate (zod)
│       ├── routes/public.js      # public REST API
│       ├── routes/admin.js       # protected admin API
│       ├── services/             # youtube, statsService (snapshots), chartService, time
│       ├── jobs/cron.js          # node-cron schedules
│       └── scripts/              # migrate, seed, seedDemo
└── client/
    ├── vite.config.js            # dev proxy /api -> :4000
    └── src/ (api.js, App.jsx, components/, pages/, styles.css)
```

## Setup

Requirements: Node 18.11+, PostgreSQL 13+, a YouTube Data API v3 key
(Google Cloud Console → enable "YouTube Data API v3" → Credentials → API key).

```bash
# 1. database
createdb ethiopian_top10

# 2. backend
cd server
cp .env.example .env        # fill in DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, YOUTUBE_API_KEY
npm install
npm run migrate             # creates tables
npm run seed                # creates the admin user + a starter artist directory
npm run dev                 # http://localhost:4000

# 3. frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Open http://localhost:5173/admin and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

**No API key yet?** `npm run seed:demo` (in `server/`) adds clearly fake `DEMO_` songs with synthetic snapshots so you can see the UI. Remove them with `npm run seed:demo:clear`.

## Adding music (admin workflow)

1. **Artists** tab: add or edit artists (a starter list is seeded).
2. **Channels** tab: paste an `@handle`, channel ID or URL of an Ethiopian channel. Its recent uploads are imported as *pending*.
3. **Videos** tab: approve pending videos (set artist and language), or add a single video by URL. Approving takes the first snapshot immediately.
4. **Overview** tab: *Update YouTube statistics* and *Generate weekly chart* run on demand. Cron does the same automatically.

Only **approved** videos can chart, so unrelated uploads from a channel never appear.

## How the chart is calculated

* Week = Monday 00:00:00 → Sunday 23:59:59, `Africa/Addis_Ababa` (UTC+3, no DST).
* `weeklyViews = views at end of week − views at start of week`, from `view_snapshots`:
  * start value = latest snapshot at/before Monday 00:00;
  * if none exists: `0` when the video was published after Monday 00:00, otherwise the first snapshot ever taken;
  * end value = latest snapshot at/before the end of the week (or now, for the current week).
* Songs are sorted by `weeklyViews` descending; the top 10 are stored in `chart_history`.
* Movement compares with the previous week's stored chart: `up`, `down`, `same`, or `new` (not on last week's chart).
* Monthly and yearly charts use the same maths, computed live from snapshots. *Fastest rising* compares the last 7 days with the 7 days before.

## Cron jobs (`server/src/jobs/cron.js`, Addis Ababa time)

| Job | Default | What it does |
|---|---|---|
| `STATS_CRON` | `0 */6 * * *` | Fetch stats → save `view_snapshots` → rebuild this week's chart |
| `FINALIZE_CRON` | `55 23 * * 0` | Sunday 23:55 final snapshot and chart for the week |
| `CHANNEL_SYNC_CRON` | `30 3 * * *` | Import new uploads from approved channels as pending |

Set `STATS_CRON=0 */12 * * *` for 12-hour snapshots. If you run several server instances, set `ENABLE_CRON=false` on all but one.

The public weekly chart is the newest generated chart, so it updates live during the week and is final after Sunday night. Early on a Monday it will show only a few hours of views; older weeks stay available in the week picker.

**Quota:** statistics cost 1 unit per 50 videos, so a 6-hourly update of 500 videos uses about 40 units/day, far under the 10,000 daily default.

## API

Public: `GET /api/charts/weekly[?week=YYYY-MM-DD]`, `/api/charts/monthly[?month=YYYY-MM]`, `/api/charts/yearly[?year=YYYY]`, `/api/charts/rising`, `/api/songs`, `/api/songs/:id`, `/api/artists[?q=]`, `/api/artists/:id`, `/api/new-music[?language=]`, `/api/search?q=`, `/api/languages`

Admin (Bearer token from `POST /api/admin/login`): `GET /summary`; `GET|POST /artists`, `PUT|DELETE /artists/:id`; `GET|POST /channels`, `POST /channels/sync`, `POST /channels/:id/sync`, `DELETE /channels/:id`; `GET|POST /songs`, `PUT|DELETE /songs/:id`; `POST /snapshots/run`, `GET /snapshots?songId=`; `GET /charts`, `POST /charts/generate`.

## Security

dotenv config, Helmet (with a CSP allowing YouTube embeds), CORS allow-list (`CLIENT_ORIGIN`), global and login-specific rate limits, zod validation on every input, parameterised SQL only, bcrypt password hashes, JWT-protected admin routes (8 h), uniform-time login failures, API key never sent to the browser or logged.

## Production

```bash
cd client && npm run build      # outputs client/dist
cd ../server && NODE_ENV=production npm start
```

If `client/dist` exists, Express serves it, so one process serves the site and API. Set `TRUST_PROXY=1` behind a proxy, `DATABASE_SSL=true` for hosted Postgres, and `CLIENT_ORIGIN` to your site URL if the API is on a different domain (then also set `VITE_API_URL` when building the client).
