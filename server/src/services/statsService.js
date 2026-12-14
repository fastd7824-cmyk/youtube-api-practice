import prisma from '../db.js';
import { getVideos, getChannel, getRecentUploads } from './youtube.js';
import { HttpError } from '../errors.js';

let statsRunning = false;

/**
 * Fetch current YouTube statistics for approved songs (or a subset) and store
 * one row per song in view_snapshots + refresh the latest_* columns.
 */
export async function updateStatistics(songIds = null) {
  if (statsRunning) throw new HttpError(409, 'A statistics update is already running.');
  statsRunning = true;
  try {
    const songs = songIds
      ? await prisma.song.findMany({ where: { id: { in: songIds } }, select: { id: true, youtubeVideoId: true } })
      : await prisma.song.findMany({ where: { status: 'approved' }, select: { id: true, youtubeVideoId: true } });

    if (!songs.length) return { checked: 0, updated: 0, missing: 0 };

    const videos = await getVideos(songs.map((s) => s.youtubeVideoId));
    const byId = new Map(videos.map((v) => [v.id, v]));
    let updated = 0;

    for (const s of songs) {
      const v = byId.get(s.youtubeVideoId);
      if (!v) continue;

      await prisma.viewSnapshot.create({
        data: { songId: s.id, views: v.views, likes: v.likes, comments: v.comments },
      });

      await prisma.song.update({
        where: { id: s.id },
        data: {
          latestViews: v.views,
          latestLikes: v.likes,
          latestComments: v.comments,
          thumbnailUrl: v.thumbnail ?? undefined,
          statsUpdatedAt: new Date(),
        },
      });
      updated++;
    }

    console.log(`[stats] snapshot saved for ${updated}/${songs.length} songs`);
    return { checked: songs.length, updated, missing: songs.length - updated };
  } finally {
    statsRunning = false;
  }
}

/** Import recent uploads of one channel as pending songs. */
export async function syncChannel(channel) {
  let playlist = channel.uploadsPlaylistId;

  if (!playlist) {
    const info = await getChannel({ id: channel.youtubeChannelId });
    playlist = info.uploadsPlaylistId;
    await prisma.channel.update({
      where: { id: channel.id },
      data: {
        uploadsPlaylistId: playlist,
        title: channel.title ?? info.title,
      },
    });
  }

  if (!playlist) return { imported: 0 };

  const videos = await getRecentUploads(playlist, 25);
  let imported = 0;

  for (const v of videos) {
    const existing = await prisma.song.findUnique({ where: { youtubeVideoId: v.id } });
    if (existing) continue;

    await prisma.song.create({
      data: {
        title: v.title,
        artistId: channel.artistId,
        channelId: channel.id,
        youtubeVideoId: v.id,
        thumbnailUrl: v.thumbnail,
        publishedAt: v.publishedAt ? new Date(v.publishedAt) : null,
        language: channel.defaultLanguage,
        status: 'pending',
        latestViews: v.views,
        latestLikes: v.likes,
        latestComments: v.comments,
        statsUpdatedAt: new Date(),
      },
    });
    imported++;
  }

  await prisma.channel.update({ where: { id: channel.id }, data: { lastSyncedAt: new Date() } });
  return { imported };
}

export async function syncAllChannels() {
  const channels = await prisma.channel.findMany({ orderBy: { id: 'asc' } });
  let imported = 0;
  for (const ch of channels) {
    try { imported += (await syncChannel(ch)).imported; }
    catch (e) { console.error(`[channels] sync failed for ${ch.youtubeChannelId}: ${e.message}`); }
  }
  console.log(`[channels] imported ${imported} new pending videos from ${channels.length} channels`);
  return { channels: channels.length, imported };
}
