import { config } from '../config.js';
import { HttpError } from '../errors.js';

const BASE = 'https://www.googleapis.com/youtube/v3';

async function yt(path, params) {
  if (!config.youtubeKey) throw new HttpError(503, 'YOUTUBE_API_KEY is not configured on the server.');
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries({ ...params, key: config.youtubeKey })) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // Log the reason, never the URL (it contains the API key).
    console.error(`[youtube] ${path} failed: ${res.status} ${body?.error?.message ?? ''}`);
    throw new HttpError(502, `YouTube API request failed (${res.status}).`);
  }
  return res.json();
}

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** Accepts a bare 11-char id or any common YouTube URL. Returns the video id or null. */
export function parseVideoId(input) {
  const s = String(input).trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1, 12) || null;
    if (u.hostname.endsWith('youtube.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/);
      if (m) return m[1];
    }
  } catch { /* not a URL */ }
  return null;
}

/** Accepts UC... id, @handle, or channel URL. Returns { id } or { handle }. */
export function parseChannelInput(input) {
  const s = String(input).trim();
  if (/^UC[\w-]{22}$/.test(s)) return { id: s };
  if (/^@[\w.-]+$/.test(s)) return { handle: s };
  try {
    const u = new URL(s);
    const m1 = u.pathname.match(/\/channel\/(UC[\w-]{22})/);
    if (m1) return { id: m1[1] };
    const m2 = u.pathname.match(/\/(@[\w.-]+)/);
    if (m2) return { handle: m2[1] };
  } catch { /* not a URL */ }
  return null;
}

const toVideo = (v) => {
  const t = v.snippet?.thumbnails || {};
  return {
    id: v.id,
    title: v.snippet?.title ?? 'Untitled',
    channelId: v.snippet?.channelId,
    channelTitle: v.snippet?.channelTitle,
    publishedAt: v.snippet?.publishedAt,
    thumbnail: (t.maxres || t.standard || t.high || t.medium || t.default || {}).url ?? null,
    views: Number(v.statistics?.viewCount ?? 0),
    likes: Number(v.statistics?.likeCount ?? 0),       // may be hidden by the uploader
    comments: Number(v.statistics?.commentCount ?? 0), // may be disabled
  };
};

/** videos.list - 1 quota unit per 50 videos. */
export async function getVideos(ids) {
  const out = [];
  for (const group of chunk([...new Set(ids)], 50)) {
    const data = await yt('/videos', { part: 'snippet,statistics', id: group.join(','), maxResults: 50 });
    out.push(...(data.items ?? []).map(toVideo));
  }
  return out;
}

export async function getChannel(parsed) {
  const params = { part: 'snippet,contentDetails' };
  if (parsed.id) params.id = parsed.id; else params.forHandle = parsed.handle;
  const data = await yt('/channels', params);
  const c = data.items?.[0];
  if (!c) throw new HttpError(404, 'YouTube channel not found.');
  return { id: c.id, title: c.snippet.title, uploadsPlaylistId: c.contentDetails?.relatedPlaylists?.uploads ?? null };
}

/** Most recent uploads of a channel (playlistItems = 1 unit, videos = 1 unit). */
export async function getRecentUploads(uploadsPlaylistId, max = 25) {
  const data = await yt('/playlistItems', { part: 'contentDetails', playlistId: uploadsPlaylistId, maxResults: max });
  const ids = (data.items ?? []).map((i) => i.contentDetails.videoId);
  return ids.length ? getVideos(ids) : [];
}
