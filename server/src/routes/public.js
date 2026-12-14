import { Router } from 'express';
import { z } from 'zod';
import prisma from '../db.js';
import { wrap, HttpError } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { LANGUAGES, config } from '../config.js';
import { weekRange, monthRange, yearRange } from '../services/time.js';
import { getWeeklyChart, liveChart, fastestRising, shapeSong, shapeArtistRef } from '../services/chartService.js';

const router = Router();
router.use((_req, res, next) => { res.set('Cache-Control', 'public, max-age=60'); next(); });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const idParams = z.object({ id: z.coerce.number().int().positive() });
const paging = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

// ---------- Charts ----------
router.get('/charts/weekly', validate(z.object({ week: isoDate.optional() }), 'query'),
  wrap(async (req, res) => res.json(await getWeeklyChart(req.query.week))));

router.get('/charts/monthly', validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }), 'query'),
  wrap(async (req, res) => {
    const range = monthRange(req.query.month);
    res.json({ period: { type: 'month', start: range.startDate, end: range.endDate }, entries: await liveChart(range, 10) });
  }));

router.get('/charts/yearly', validate(z.object({ year: z.string().regex(/^\d{4}$/).optional() }), 'query'),
  wrap(async (req, res) => {
    const range = yearRange(req.query.year);
    res.json({ period: { type: 'year', start: range.startDate, end: range.endDate }, entries: await liveChart(range, 10) });
  }));

router.get('/charts/rising', wrap(async (_req, res) => res.json({ entries: await fastestRising(10) })));

router.get('/languages', (_req, res) => res.json({ languages: LANGUAGES }));

// ---------- Songs ----------
router.get('/songs', validate(paging.extend({
  sort: z.enum(['views', 'recent']).default('views'),
  language: z.string().max(40).optional(),
}), 'query'), wrap(async (req, res) => {
  const { limit, offset, sort, language } = req.query;
  const songs = await prisma.song.findMany({
    where: { status: 'approved', ...(language ? { language } : {}) },
    include: { artist: true },
    orderBy: sort === 'recent' ? { publishedAt: 'desc' } : { latestViews: 'desc' },
    take: limit,
    skip: offset,
  });
  res.json({
    items: songs.map((s) => ({
      ...shapeSong(s),
      artist: shapeArtistRef(s),
      lifetimeViews: Number(s.latestViews),
    })),
  });
}));

router.get('/songs/:id', validate(idParams, 'params'), wrap(async (req, res) => {
  const song = await prisma.song.findFirst({
    where: { id: Number(req.params.id), status: 'approved' },
    include: { artist: true },
  });
  if (!song) throw new HttpError(404, 'Song not found.');

  const wk = weekRange();
  const weeklyRaw = await prisma.$queryRaw`
    SELECT GREATEST(COALESCE(end_views(${song.id}::int, ${wk.end.toJSDate()}::timestamptz), 0)
                  - COALESCE(baseline_views(${song.id}::int, ${wk.start.toJSDate()}::timestamptz), 0), 0) AS period_views`;
  const weekly = Number(weeklyRaw[0]?.period_views ?? 0);

  const history = await prisma.chartHistory.findMany({
    where: { songId: song.id },
    include: { chart: true },
    orderBy: { chart: { weekStart: 'desc' } },
  });

  const series = await prisma.$queryRaw`
    SELECT (captured_at AT TIME ZONE ${config.tz})::date AS day, MAX(views) AS views
    FROM view_snapshots
    WHERE song_id = ${song.id} AND captured_at > now() - interval '90 days'
    GROUP BY 1 ORDER BY 1`;

  res.json({
    song: {
      ...shapeSong(song),
      artist: shapeArtistRef(song),
      lifetimeViews: Number(song.latestViews),
      likes: Number(song.latestLikes),
      comments: Number(song.latestComments),
      weeklyViews: weekly,
      statsUpdatedAt: song.statsUpdatedAt,
      peakRank: history.length ? Math.min(...history.map((h) => h.rank)) : null,
      weeksOnChart: history.length,
    },
    chartHistory: history.map((h) => ({
      weekStart: h.chart.weekStart,
      weekEnd: h.chart.weekEnd,
      rank: h.rank,
      previousRank: h.previousRank,
      movement: h.movement,
      weeklyViews: Number(h.weeklyViews),
    })),
    viewsSeries: series.map((r) => ({ day: r.day, views: Number(r.views) })),
  });
}));

// ---------- Artists ----------
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

router.get('/artists', validate(z.object({ q: z.string().trim().max(60).optional() }), 'query'),
  wrap(async (req, res) => {
    const artists = await prisma.artist.findMany({
      where: req.query.q ? { name: { contains: req.query.q, mode: 'insensitive' } } : {},
      include: { songs: { where: { status: 'approved' }, select: { latestViews: true } } },
      orderBy: { name: 'asc' },
    });
    const items = artists
      .map((a) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        imageUrl: a.imageUrl,
        songCount: a.songs.length,
        totalViews: a.songs.reduce((sum, s) => sum + Number(s.latestViews), 0),
      }))
      .sort((a, b) => b.totalViews - a.totalViews);
    res.json({ items });
  }));

router.get('/artists/:id', validate(idParams, 'params'), wrap(async (req, res) => {
  const artist = await prisma.artist.findUnique({ where: { id: Number(req.params.id) } });
  if (!artist) throw new HttpError(404, 'Artist not found.');

  const songs = await prisma.song.findMany({
    where: { artistId: artist.id, status: 'approved' },
    include: {
      chartEntries: { select: { rank: true, weeklyViews: true }, orderBy: { rank: 'asc' } },
    },
    orderBy: { latestViews: 'desc' },
  });

  const history = await prisma.chartHistory.findMany({
    where: { song: { artistId: artist.id } },
    include: { chart: true, song: { select: { id: true, title: true } } },
    orderBy: [{ chart: { weekStart: 'desc' } }, { rank: 'asc' }],
    take: 100,
  });

  res.json({
    artist: { id: artist.id, name: artist.name, slug: artist.slug, bio: artist.bio, imageUrl: artist.imageUrl },
    songs: songs.map((s) => ({
      ...shapeSong(s),
      lifetimeViews: Number(s.latestViews),
      bestRank: s.chartEntries.length ? Math.min(...s.chartEntries.map((e) => e.rank)) : null,
      chartWeeks: s.chartEntries.length,
    })),
    chartHistory: history.map((h) => ({
      weekStart: h.chart.weekStart,
      rank: h.rank,
      weeklyViews: Number(h.weeklyViews),
      movement: h.movement,
      songId: h.song.id,
      title: h.song.title,
    })),
  });
}));

// ---------- New music ----------
router.get('/new-music', validate(z.object({
  language: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
}), 'query'), wrap(async (req, res) => {
  const songs = await prisma.song.findMany({
    where: { status: 'approved', ...(req.query.language ? { language: req.query.language } : {}) },
    include: { artist: true },
    orderBy: { publishedAt: 'desc' },
    take: req.query.limit,
  });

  const langGroups = await prisma.song.groupBy({
    by: ['language'],
    where: { status: 'approved', artistId: { not: null } },
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
  });

  res.json({
    languages: langGroups.map((l) => ({ language: l.language, count: l._count.id })),
    items: songs.map((s) => ({ ...shapeSong(s), artist: shapeArtistRef(s), lifetimeViews: Number(s.latestViews) })),
  });
}));

// ---------- Search ----------
router.get('/search', validate(z.object({ q: z.string().trim().min(2).max(60) }), 'query'),
  wrap(async (req, res) => {
    const q = req.query.q;
    const [songs, artists] = await Promise.all([
      prisma.song.findMany({
        where: {
          status: 'approved',
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { artist: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: { artist: true },
        orderBy: { latestViews: 'desc' },
        take: 20,
      }),
      prisma.artist.findMany({
        where: { name: { contains: q, mode: 'insensitive' } },
        take: 12,
      }),
    ]);
    res.json({
      songs: songs.map((s) => ({ ...shapeSong(s), artist: shapeArtistRef(s), lifetimeViews: Number(s.latestViews) })),
      artists: artists.map((a) => ({ id: a.id, name: a.name, imageUrl: a.imageUrl })),
    });
  }));

export default router;
