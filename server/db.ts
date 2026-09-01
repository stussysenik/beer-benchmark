import { kv } from '@vercel/kv';
import { beers, bars, seasons, getBarById, getCurrentSeasonSlug } from './data';

// In-memory fallback for local dev when Vercel KV env vars aren't set
const memoryStore = new Map<string, unknown>();
const hasKv = process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN;

async function kvGet<T>(key: string): Promise<T | null> {
  if (hasKv) return kv.get<T>(key);
  return (memoryStore.get(key) as T) ?? null;
}

async function kvSet(key: string, value: unknown): Promise<void> {
  if (hasKv) return kv.set(key, value);
  memoryStore.set(key, value);
}

async function kvDel(key: string): Promise<void> {
  if (hasKv) return kv.del(key);
  memoryStore.delete(key);
}

async function kvKeys(pattern: string): Promise<string[]> {
  if (hasKv) return kv.keys(pattern);
  const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
  return [...memoryStore.keys()].filter(k => regex.test(k));
}

// ─── Types ─────────────────────────────────────────────────────────

export interface RankingEntry {
  rank: number;
  beer_id: number;
  beer_name: string;
  brewery: string;
  style: string;
  abv: number;
  color: string;
  emoji: string;
  bar_id: number;
  bar_name: string;
  like_count: number;
  season_breakdown: { season: string; emoji: string; likes: number }[];
}

export interface LikeResult {
  liked: boolean;
  beerId: number;
  likeCount: number;
}

export interface Stats {
  totalBars: number;
  totalBeers: number;
  totalLikes: number;
  totalFans: number;
}

// ─── Likes (Vercel KV) ─────────────────────────────────────────────

export async function toggleLike(beerId: number, userToken: string, seasonSlug?: string): Promise<LikeResult> {
  const season = seasonSlug || getCurrentSeasonSlug();
  const key = `like:${beerId}:${userToken}:${season}`;
  const exists = await kvGet(key);

  let liked: boolean;
  if (exists) {
    await kvDel(key);
    liked = false;
  } else {
    await kvSet(key, { beerId, season, at: Date.now() });
    liked = true;
  }

  const count = await getLikeCount(beerId);
  return { liked, beerId, likeCount: count };
}

export async function getLikeCount(beerId: number): Promise<number> {
  const keys = await kvKeys(`like:${beerId}:*`);
  return keys.length;
}

export async function getUserLikes(userToken: string): Promise<number[]> {
  const keys = await kvKeys(`like:*:${userToken}:*`);
  const ids: number[] = [];
  for (const key of keys) {
    const data = await kvGet<{ beerId: number }>(key);
    if (data) ids.push(data.beerId);
  }
  return ids;
}

// ─── Rankings ──────────────────────────────────────────────────────

export async function getTop10(seasonSlug?: string): Promise<RankingEntry[]> {
  const counts: { beerId: number; count: number }[] = [];

  for (const beer of beers) {
    const count = seasonSlug
      ? (await kvKeys(`like:${beer.id}:*:${seasonSlug}`)).length
      : await getLikeCount(beer.id);
    counts.push({ beerId: beer.id, count });
  }

  counts.sort((a, b) => b.count - a.count);

  const top = counts.slice(0, 10);
  const entries: RankingEntry[] = [];

  for (let i = 0; i < top.length; i++) {
    const { beerId, count } = top[i];
    const beer = beers.find(b => b.id === beerId);
    if (!beer) continue;

    const bar = getBarById(beer.bar_id);
    const seasonBreakdown = await getSeasonBreakdown(beerId);

    entries.push({
      rank: i + 1,
      beer_id: beer.id,
      beer_name: beer.name,
      brewery: beer.brewery,
      style: beer.style,
      abv: beer.abv,
      color: beer.color,
      emoji: beer.emoji,
      bar_id: beer.bar_id,
      bar_name: bar?.name ?? '',
      like_count: count,
      season_breakdown: seasonBreakdown
    });
  }

  return entries;
}

async function getSeasonBreakdown(beerId: number): Promise<{ season: string; emoji: string; likes: number }[]> {
  const result: { season: string; emoji: string; likes: number }[] = [];
  for (const season of seasons) {
    const count = (await kvKeys(`like:${beerId}:*:${season.slug}`)).length;
    result.push({ season: season.name, emoji: season.emoji, likes: count });
  }
  return result;
}

// ─── Stats ─────────────────────────────────────────────────────────

export async function getStats(): Promise<Stats> {
  const allKeys = await kvKeys('like:*');
  const uniqueUsers = new Set<string>();
  for (const key of allKeys) {
    const parts = key.split(':');
    if (parts[2]) uniqueUsers.add(parts[2]);
  }

  return {
    totalBars: bars.length,
    totalBeers: beers.length,
    totalLikes: allKeys.length,
    totalFans: uniqueUsers.size
  };
}
