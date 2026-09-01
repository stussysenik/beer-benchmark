import { toggleLike, getStats } from '../db';
import { broadcast } from '../events';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const beerId = Number(body.beerId);
  const token = String(body.token || `fan_${crypto.randomUUID()}`);

  if (!beerId) {
    throw createError({ statusCode: 400, message: 'beerId is required' });
  }

  const result = toggleLike(beerId, token);
  const stats = getStats();

  broadcast('like', {
    beerId: result.beerId,
    likeCount: result.likeCount,
    liked: result.liked,
    stats
  });

  return { ...result, token, stats };
});
