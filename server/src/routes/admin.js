import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import prisma from '../db.js';
import { wrap, HttpError } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { requireAdmin, signAdminToken } from '../middleware/auth.js';
import { LANGUAGES } from '../config.js';
import { getVideos, getChannel, parseVideoId, parseChannelInput } from '../services/youtube.js';
import { updateStatistics, syncChannel, syncAllChannels } from '../services/statsService.js';
import { generateWeeklyChart } from '../services/chartService.js';

const router = Router();
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const lang = z.enum(LANGUAGES);
const idParams = z.object({ id: z.coerce.number().int().positive() });
const httpsUrl = z.string().trim().url().max(500).refine((u) => u.startsWith('https://'), 'must be an https URL');
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// ---------- Auth ----------
router.post('/login', validate(z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
})), wrap(async (req, res) => {
  const user = await prisma.adminUser.findUnique({ where: { email: req.body.email } });
  const ok = await bcrypt.compare(req.body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Incorrect email or password.');
  res.json({ token: signAdminToken(user), email: user.email });
}));

router.use(requireAdmin);

// ---------- Summary ----------
router.get('/summary', wrap(async (_req, res) => {
  const [artistCount, channelCount, approvedCount, pendingCount, lastSnap, lastChart] = await Promise.all([
    prisma.artist.count(),
    prisma.channel.count(),
    prisma.song.count({ where: { status: 'approved' } }),
    prisma.song.count({ where: { status: 'pending' } }),
    prisma.viewSnapshot.findFirst({ orderBy: { capturedAt: 'desc' }, select: { capturedAt: true } }),
    prisma.weeklyChart.findFirst({ orderBy: { weekStart: 'desc' }, select: { weekStart: true, generatedAt: true } }),
  ]);
  res.json({
    counts: { artists: artistCount, channels: channelCount, approved: approvedCount, pending: pendingCount },
    lastSnapshotAt: lastSnap?.capturedAt ?? null,
    lastChart: lastChart ?? null,
  });
}));

// ---------- Artists ----------
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function uniqueSlug(name, ignoreId = 0) {
  const base = slugify(name) || `artist-${crypto.randomBytes(3).toString('hex')}`;
  for (let i = 0; i < 50; i++) {
    const slug = i ? `${base}-${i + 1}` : base;
    const existing = await prisma.artist.findFirst({ where: { slug, NOT: { id: ignoreId } } });
    if (!existing) return slug;
  }
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

const artistBody = z.object({
  name: z.string().trim().min(1).max(120),
  bio: z.string().trim().max(2000).optional().nullable(),
  imageUrl: httpsUrl.optional().nullable().or(z.literal('').transform(() => null)),
});

router.get('/artists', wrap(async (_req, res) => {
  const artists = await prisma.artist.findMany({ orderBy: { name: 'asc' } });
  res.json({ items: artists.map((a) => ({ id: a.id, name: a.name, slug: a.slug, bio: a.bio, imageUrl: a.imageUrl })) });
}));

router.post('/artists', validate(artistBody), wrap(async (req, res) => {
  const { name, bio = null, imageUrl = null } = req.body;
  const artist = await prisma.artist.create({
    data: { name, slug: await uniqueSlug(name), bio, imageUrl },
  });
  res.status(201).json({ id: artist.id, name: artist.name, slug: artist.slug });
}));

router.put('/artists/:id', validate(idParams, 'params'), validate(artistBody), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const { name, bio = null, imageUrl = null } = req.body;
  try {
    const artist = await prisma.artist.update({
      where: { id },
      data: { name, slug: await uniqueSlug(name, id), bio, imageUrl },
    });
    res.json({ id: artist.id, name: artist.name, slug: artist.slug });
  } catch (e) {
    if (e.code === 'P2025') throw new HttpError(404, 'Artist not found.');
    throw e;
  }
}));

router.delete('/artists/:id', validate(idParams, 'params'), wrap(async (req, res) => {
  try {
    await prisma.artist.delete({ where: { id: Number(req.params.id) } });
    res.status(204).end();
  } catch (e) {
    if (e.code === 'P2025') throw new HttpError(404, 'Artist not found.');
    if (e.code === 'P2003') throw new HttpError(409, 'This artist still has songs. Delete or reassign them first.');
    throw e;
  }
}));

// ---------- Channels ----------
router.get('/channels', wrap(async (_req, res) => {
  const channels = await prisma.channel.findMany({ include: { artist: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({
    items: channels.map((c) => ({
      id: c.id, youtubeChannelId: c.youtubeChannelId, title: c.title,
      artistId: c.artistId, artistName: c.artist?.name ?? null,
      defaultLanguage: c.defaultLanguage, lastSyncedAt: c.lastSyncedAt,
    })),
  });
}));

router.post('/channels', validate(z.object({
  channel: z.string().trim().min(2).max(300),
  artistId: z.coerce.number().int().positive().optional().nullable(),
  defaultLanguage: lang.default('Amharic'),
})), wrap(async (req, res) => {
  const parsed = parseChannelInput(req.body.channel);
  if (!parsed) throw new HttpError(400, 'Enter a channel ID (UC…), an @handle or a channel URL.');
  const info = await getChannel(parsed);
  const ch = await prisma.channel.upsert({
    where: { youtubeChannelId: info.id },
    update: { title: info.title, artistId: req.body.artistId ?? null, defaultLanguage: req.body.defaultLanguage, uploadsPlaylistId: info.uploadsPlaylistId },
    create: { youtubeChannelId: info.id, title: info.title, artistId: req.body.artistId ?? null, defaultLanguage: req.body.defaultLanguage, uploadsPlaylistId: info.uploadsPlaylistId },
  });
  const sync = await syncChannel(ch);
  res.status(201).json({ id: ch.id, title: ch.title, imported: sync.imported });
}));

router.post('/channels/sync', wrap(async (_req, res) => res.json(await syncAllChannels())));

router.post('/channels/:id/sync', validate(idParams, 'params'), wrap(async (req, res) => {
  const ch = await prisma.channel.findUnique({ where: { id: Number(req.params.id) } });
  if (!ch) throw new HttpError(404, 'Channel not found.');
  res.json(await syncChannel(ch));
}));

router.delete('/channels/:id', validate(idParams, 'params'), wrap(async (req, res) => {
  await prisma.channel.delete({ where: { id: Number(req.params.id) } });
  res.status(204).end();
}));

// ---------- Songs ----------
const shapeAdminSong = (s) => ({
  id: s.id, title: s.title, youtubeVideoId: s.youtubeVideoId, thumbnailUrl: s.thumbnailUrl,
  language: s.language, status: s.status, artistId: s.artistId,
  artistName: s.artist?.name ?? null, views: Number(s.latestViews), publishedAt: s.publishedAt,
});

router.get('/songs', validate(z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() }), 'query'),
  wrap(async (req, res) => {
    const songs = await prisma.song.findMany({
      where: req.query.status ? { status: req.query.status } : {},
      include: { artist: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    res.json({ items: songs.map(shapeAdminSong) });
  }));

router.post('/songs', validate(z.object({
  video: z.string().trim().min(5).max(300),
  artistId: z.coerce.number().int().positive(),
  language: lang.default('Amharic'),
  approve: z.boolean().default(true),
})), wrap(async (req, res) => {
  const id = parseVideoId(req.body.video);
  if (!id) throw new HttpError(400, 'Could not read a YouTube video ID from that input.');
  const [v] = await getVideos([id]);
  if (!v) throw new HttpError(404, 'YouTube returned no video for that ID (private or removed?).');

  const artist = await prisma.artist.findUnique({ where: { id: req.body.artistId } });
  if (!artist) throw new HttpError(400, 'Artist does not exist.');

  const existing = await prisma.song.findUnique({ where: { youtubeVideoId: v.id } });
  if (existing) throw new HttpError(409, 'That video is already in the database.');

  const song = await prisma.song.create({
    data: {
      title: v.title, artistId: artist.id, youtubeVideoId: v.id,
      thumbnailUrl: v.thumbnail, publishedAt: v.publishedAt ? new Date(v.publishedAt) : null,
      language: req.body.language, status: req.body.approve ? 'approved' : 'pending',
      latestViews: v.views, latestLikes: v.likes, latestComments: v.comments, statsUpdatedAt: new Date(),
    },
  });

  if (req.body.approve) {
    await prisma.viewSnapshot.create({ data: { songId: song.id, views: v.views, likes: v.likes, comments: v.comments } });
  }
  res.status(201).json({ id: song.id, title: v.title });
}));

router.put('/songs/:id', validate(idParams, 'params'), validate(z.object({
  title: z.string().trim().min(1).max(300).optional(),
  artistId: z.coerce.number().int().positive().optional(),
  language: lang.optional(),
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
})), wrap(async (req, res) => {
  const cur = await prisma.song.findUnique({ where: { id: Number(req.params.id) } });
  if (!cur) throw new HttpError(404, 'Song not found.');
  const b = req.body;
  const nextStatus = b.status ?? cur.status;
  const nextArtistId = b.artistId ?? cur.artistId;
  if (nextStatus === 'approved' && !nextArtistId) throw new HttpError(400, 'Assign an artist before approving this video.');

  await prisma.song.update({
    where: { id: cur.id },
    data: { title: b.title ?? cur.title, artistId: nextArtistId, language: b.language ?? cur.language, status: nextStatus },
  });

  if (nextStatus === 'approved' && cur.status !== 'approved') {
    try { await updateStatistics([cur.id]); }
    catch (e) { console.warn(`[songs] initial snapshot skipped: ${e.message}`); }
  }
  res.json({ ok: true });
}));

router.delete('/songs/:id', validate(idParams, 'params'), wrap(async (req, res) => {
  await prisma.song.delete({ where: { id: Number(req.params.id) } });
  res.status(204).end();
}));

// ---------- Snapshots & charts ----------
router.post('/snapshots/run', wrap(async (_req, res) => res.json(await updateStatistics())));

router.get('/snapshots', validate(z.object({ songId: z.coerce.number().int().positive() }), 'query'),
  wrap(async (req, res) => {
    const items = await prisma.viewSnapshot.findMany({
      where: { songId: Number(req.query.songId) },
      orderBy: { capturedAt: 'desc' },
      take: 100,
    });
    res.json({ items });
  }));

router.get('/charts', wrap(async (_req, res) => {
  const charts = await prisma.weeklyChart.findMany({
    orderBy: { weekStart: 'desc' },
    take: 52,
    include: { _count: { select: { entries: true } } },
  });
  res.json({ items: charts.map((c) => ({ id: c.id, weekStart: c.weekStart, weekEnd: c.weekEnd, generatedAt: c.generatedAt, entries: c._count.entries })) });
}));

router.post('/charts/generate', validate(z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })),
  wrap(async (req, res) => res.json(await generateWeeklyChart(req.body.week))));

export default router;
