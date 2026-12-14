import prisma from '../db.js';
import { weekRange, monthRange, yearRange, now } from './time.js';

export const youtubeUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

export function shapeSong(s) {
  return {
    id: s.id,
    title: s.title,
    youtubeVideoId: s.youtubeVideoId,
    youtubeUrl: youtubeUrl(s.youtubeVideoId),
    thumbnailUrl: s.thumbnailUrl,
    language: s.language,
    publishedAt: s.publishedAt,
  };
}

export const shapeArtistRef = (s) => ({ id: s.artist?.id ?? s.artistId, name: s.artist?.name ?? s.artistName });

// ── Raw SQL helpers (Prisma $queryRaw) ───────────────────────────────────────

/**
 * Returns up to `limit` approved songs ordered by views gained in [start, end].
 * Uses the SQL helper functions end_views() / baseline_views() from schema.sql.
 */
async function periodTop(start, end, limit = 10) {
  const rows = await prisma.$queryRaw`
    SELECT s.id, s.title, s.youtube_video_id AS "youtubeVideoId",
           s.thumbnail_url AS "thumbnailUrl", s.language, s.published_at AS "publishedAt",
           a.id AS "artistId", a.name AS "artistName",
           GREATEST(COALESCE(end_views(s.id, ${end}::timestamptz), 0)
                  - COALESCE(baseline_views(s.id, ${start}::timestamptz), 0), 0) AS "periodViews",
           COALESCE(end_views(s.id, ${end}::timestamptz), 0) AS "lifetimeViews"
    FROM songs s JOIN artists a ON a.id = s.artist_id
    WHERE s.status = 'approved'
      AND GREATEST(COALESCE(end_views(s.id, ${end}::timestamptz), 0)
                 - COALESCE(baseline_views(s.id, ${start}::timestamptz), 0), 0) > 0
    ORDER BY "periodViews" DESC, "lifetimeViews" DESC, s.id
    LIMIT ${limit}`;
  return rows.map((r) => ({
    ...r,
    periodViews: Number(r.periodViews),
    lifetimeViews: Number(r.lifetimeViews),
  }));
}

/** Live chart for a month or year period. */
export async function liveChart(range, limit = 10) {
  const rows = await periodTop(range.start.toJSDate(), range.end.toJSDate(), limit);
  return rows.map((r, i) => ({
    rank: i + 1,
    periodViews: r.periodViews,
    lifetimeViews: r.lifetimeViews,
    song: { id: r.id, title: r.title, youtubeVideoId: r.youtubeVideoId, youtubeUrl: youtubeUrl(r.youtubeVideoId), thumbnailUrl: r.thumbnailUrl, language: r.language, publishedAt: r.publishedAt },
    artist: { id: r.artistId, name: r.artistName },
  }));
}

/** Songs with the fastest view growth over the last 7 days vs the 7 days before. */
export async function fastestRising(limit = 10) {
  const t0 = now().toJSDate();
  const t1 = now().minus({ days: 7 }).toJSDate();
  const t2 = now().minus({ days: 14 }).toJSDate();

  const rows = await prisma.$queryRaw`
    SELECT s.id, s.title, s.youtube_video_id AS "youtubeVideoId",
           s.thumbnail_url AS "thumbnailUrl", s.language, s.published_at AS "publishedAt",
           a.id AS "artistId", a.name AS "artistName",
           GREATEST(COALESCE(end_views(s.id,${t0}::timestamptz),0) - COALESCE(baseline_views(s.id,${t1}::timestamptz),0),0) AS recent,
           GREATEST(COALESCE(end_views(s.id,${t1}::timestamptz),0) - COALESCE(baseline_views(s.id,${t2}::timestamptz),0),0) AS prior
    FROM songs s JOIN artists a ON a.id = s.artist_id
    WHERE s.status = 'approved'
      AND GREATEST(COALESCE(end_views(s.id,${t0}::timestamptz),0) - COALESCE(baseline_views(s.id,${t1}::timestamptz),0),0) > 0
      AND GREATEST(COALESCE(end_views(s.id,${t0}::timestamptz),0) - COALESCE(baseline_views(s.id,${t1}::timestamptz),0),0)
        > GREATEST(COALESCE(end_views(s.id,${t1}::timestamptz),0) - COALESCE(baseline_views(s.id,${t2}::timestamptz),0),0)
    ORDER BY recent::float8 / GREATEST(prior, 1000) DESC, recent DESC
    LIMIT ${limit}`;

  return rows.map((r, i) => ({
    rank: i + 1,
    recentViews: Number(r.recent),
    priorViews: Number(r.prior),
    growthPct: Math.round((Number(r.recent) / Math.max(Number(r.prior), 1000) - 1) * 100),
    song: { id: r.id, title: r.title, youtubeVideoId: r.youtubeVideoId, youtubeUrl: youtubeUrl(r.youtubeVideoId), thumbnailUrl: r.thumbnailUrl, language: r.language, publishedAt: r.publishedAt },
    artist: { id: r.artistId, name: r.artistName },
  }));
}

/** Build / rebuild the weekly chart for the week containing isoDate. Idempotent. */
export async function generateWeeklyChart(isoDate) {
  const { start, end, startDate, endDate } = weekRange(isoDate);
  const prevStartDate = start.minus({ weeks: 1 }).toISODate();

  const top = await periodTop(start.toJSDate(), end.toJSDate(), 10);
  if (!top.length) {
    return { created: false, weekStart: startDate, reason: 'No approved songs have gained views in this week yet.' };
  }

  // Previous week ranks
  const prevChart = await prisma.weeklyChart.findUnique({ where: { weekStart: new Date(prevStartDate) }, include: { entries: { select: { songId: true, rank: true } } } });
  const prevRank = new Map((prevChart?.entries ?? []).map((e) => [e.songId, e.rank]));

  // Historical best rank + weeks on chart for each song
  const songIds = top.map((t) => t.id);
  const hist = await prisma.chartHistory.groupBy({
    by: ['songId'],
    where: { songId: { in: songIds }, chart: { weekStart: { lt: new Date(startDate) } } },
    _min: { rank: true },
    _count: { id: true },
  });
  const past = new Map(hist.map((h) => [h.songId, { best: h._min.rank, weeks: h._count.id }]));

  // Upsert the weekly_charts row
  const chart = await prisma.weeklyChart.upsert({
    where: { weekStart: new Date(startDate) },
    update: { weekEnd: new Date(endDate), generatedAt: new Date() },
    create: { weekStart: new Date(startDate), weekEnd: new Date(endDate) },
  });

  // Replace all entries for this week
  await prisma.chartHistory.deleteMany({ where: { chartId: chart.id } });

  for (let i = 0; i < top.length; i++) {
    const t = top[i];
    const rank = i + 1;
    const before = prevRank.get(t.id) ?? null;
    const movement = before === null ? 'new' : before > rank ? 'up' : before < rank ? 'down' : 'same';
    const h = past.get(t.id);

    await prisma.chartHistory.create({
      data: {
        chartId: chart.id,
        songId: t.id,
        rank,
        previousRank: before,
        weeklyViews: t.periodViews,
        lifetimeViews: t.lifetimeViews,
        movement,
        peakRank: Math.min(rank, h?.best ?? rank),
        weeksOnChart: (h?.weeks ?? 0) + 1,
      },
    });
  }

  console.log(`[chart] weekly chart for ${startDate} generated (${top.length} entries)`);
  return { created: true, chartId: chart.id, weekStart: startDate, weekEnd: endDate, entries: top.length };
}

function shapeEntry(e) {
  return {
    rank: e.rank,
    previousRank: e.previousRank,
    movement: e.movement,
    movementDelta: e.previousRank ? e.previousRank - e.rank : null,
    weeklyViews: Number(e.weeklyViews),
    lifetimeViews: Number(e.lifetimeViews),
    peakRank: e.peakRank,
    weeksOnChart: e.weeksOnChart,
    song: shapeSong(e.song),
    artist: { id: e.song.artist?.id, name: e.song.artist?.name },
  };
}

export async function getWeeklyChart(weekStart) {
  const chart = weekStart
    ? await prisma.weeklyChart.findUnique({ where: { weekStart: new Date(weekStart) } })
    : await prisma.weeklyChart.findFirst({ orderBy: { weekStart: 'desc' } });

  const weeks = (await prisma.weeklyChart.findMany({ orderBy: { weekStart: 'desc' }, take: 52, select: { weekStart: true } }))
    .map((w) => w.weekStart);

  if (!chart) return { chart: null, entries: [], weeks };

  const entries = await prisma.chartHistory.findMany({
    where: { chartId: chart.id },
    orderBy: { rank: 'asc' },
    include: { song: { include: { artist: true } } },
  });

  return {
    chart: { id: chart.id, weekStart: chart.weekStart, weekEnd: chart.weekEnd, generatedAt: chart.generatedAt },
    entries: entries.map(shapeEntry),
    weeks,
  };
}
