import { toggleLike, getStats, getCurrentSeasonSlug } from '../db';
import { broadcast } from '../events';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const beerId = Number(body.beerId);
  const token = String(body.token || `fan_${crypto.randomUUID()}`);
  const seasonSlug = body.season as string | undefined;

  if (!beerId) {
    throw createError({ statusCode: 400, message: 'beerId is required' });
  }

  // Resolve season if not provided (use current)
  let seasonId: number | undefined;
  if (seasonSlug) {
    const { getSeasonBySlug } = await import('../db');
    const season = await getSeasonBySlug(seasonSlug);
    seasonId = season?.id;
  }

  const result = await toggleLike(beerId, token, seasonId);
  const stats = await getStats();

  broadcast('like', {
    beerId: result.beerId,
    likeCount: result.likeCount,
    liked: result.liked,
    stats,
    season: seasonSlug || getCurrentSeasonSlug()
  });

  return { ...result, token, stats };
});
