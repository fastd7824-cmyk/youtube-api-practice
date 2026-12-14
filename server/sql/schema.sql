-- Ethiopian Top 10 - PostgreSQL schema (idempotent)

CREATE TABLE IF NOT EXISTS admin_users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS artists (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  slug       TEXT NOT NULL UNIQUE,
  bio        TEXT,
  image_url  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Approved YouTube channels whose uploads are imported as pending songs.
CREATE TABLE IF NOT EXISTS channels (
  id                  SERIAL PRIMARY KEY,
  youtube_channel_id  TEXT NOT NULL UNIQUE,
  title               TEXT,
  artist_id           INT REFERENCES artists(id) ON DELETE SET NULL,
  default_language    TEXT NOT NULL DEFAULT 'Amharic',
  uploads_playlist_id TEXT,
  last_synced_at      TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS songs (
  id               SERIAL PRIMARY KEY,
  title            TEXT NOT NULL,
  artist_id        INT REFERENCES artists(id) ON DELETE RESTRICT,
  channel_id       INT REFERENCES channels(id) ON DELETE SET NULL,
  youtube_video_id TEXT NOT NULL UNIQUE,
  thumbnail_url    TEXT,
  published_at     TIMESTAMPTZ,
  language         TEXT NOT NULL DEFAULT 'Amharic',
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  latest_views     BIGINT NOT NULL DEFAULT 0,
  latest_likes     BIGINT NOT NULL DEFAULT 0,
  latest_comments  BIGINT NOT NULL DEFAULT 0,
  stats_updated_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS songs_status_idx    ON songs (status);
CREATE INDEX IF NOT EXISTS songs_artist_idx    ON songs (artist_id);
CREATE INDEX IF NOT EXISTS songs_published_idx ON songs (published_at DESC);

CREATE TABLE IF NOT EXISTS view_snapshots (
  id          BIGSERIAL PRIMARY KEY,
  song_id     INT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  views       BIGINT NOT NULL,
  likes       BIGINT NOT NULL DEFAULT 0,
  comments    BIGINT NOT NULL DEFAULT 0,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS snapshots_song_time_idx ON view_snapshots (song_id, captured_at DESC);

-- One row per chart week (Monday..Sunday, Africa/Addis_Ababa).
CREATE TABLE IF NOT EXISTS weekly_charts (
  id           SERIAL PRIMARY KEY,
  week_start   DATE NOT NULL UNIQUE,   -- Monday
  week_end     DATE NOT NULL,          -- Sunday
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chart_history (
  id             SERIAL PRIMARY KEY,
  chart_id       INT NOT NULL REFERENCES weekly_charts(id) ON DELETE CASCADE,
  song_id        INT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  rank           INT NOT NULL CHECK (rank BETWEEN 1 AND 100),
  previous_rank  INT,
  weekly_views   BIGINT NOT NULL,
  lifetime_views BIGINT NOT NULL,
  movement       TEXT NOT NULL CHECK (movement IN ('up','down','same','new')),
  peak_rank      INT NOT NULL,
  weeks_on_chart INT NOT NULL,
  UNIQUE (chart_id, rank),
  UNIQUE (chart_id, song_id)
);
CREATE INDEX IF NOT EXISTS chart_history_song_idx ON chart_history (song_id);

-- ---------------------------------------------------------------------------
-- Helper functions used by every chart (weekly / monthly / yearly / rising)
-- ---------------------------------------------------------------------------

-- Latest known lifetime views at or before p_ts (NULL if none).
CREATE OR REPLACE FUNCTION end_views(p_song INT, p_ts TIMESTAMPTZ) RETURNS BIGINT AS $$
  SELECT views FROM view_snapshots
  WHERE song_id = p_song AND captured_at <= p_ts
  ORDER BY captured_at DESC LIMIT 1;
$$ LANGUAGE sql STABLE;

-- Views at the START of a period:
--   1. latest snapshot at or before the period start, else
--   2. 0 if the video was published after the period start, else
--   3. the first snapshot we ever took (earliest observed value).
CREATE OR REPLACE FUNCTION baseline_views(p_song INT, p_ts TIMESTAMPTZ) RETURNS BIGINT AS $$
  SELECT COALESCE(
    (SELECT views FROM view_snapshots
      WHERE song_id = p_song AND captured_at <= p_ts
      ORDER BY captured_at DESC LIMIT 1),
    CASE WHEN (SELECT published_at FROM songs WHERE id = p_song) >= p_ts THEN 0
         ELSE (SELECT views FROM view_snapshots WHERE song_id = p_song ORDER BY captured_at ASC LIMIT 1)
    END
  );
$$ LANGUAGE sql STABLE;
