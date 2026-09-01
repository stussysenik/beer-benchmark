import { toggleLike, getStats } from '../db';
import { getCurrentSeasonSlug } from '../data';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const beerId = Number(body.beerId);
  const token = String(body.token || `fan_${crypto.randomUUID()}`);
  const season = String(body.season || getCurrentSeasonSlug());

  if (!beerId) {
    throw createError({ statusCode: 400, message: 'beerId is required' });
  }

  const result = await toggleLike(beerId, token, season);
  const stats = await getStats();

  return { ...result, token, stats, season };
});
