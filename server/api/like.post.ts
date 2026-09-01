import { toggleLike, getStats } from '../db';
import { broadcast } from '../events';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const { beerId, token } = body;

  if (!beerId) {
    throw createError({ statusCode: 400, message: 'beerId is required' });
  }

  // Generate anonymous token if not provided
  const userToken = token || `fan_${crypto.randomUUID()}`;

  const result = toggleLike(Number(beerId), userToken);
  const stats = getStats();

  // Broadcast real-time update to all SSE clients
  broadcast('like', {
    beerId: result.beerId,
    likeCount: result.likeCount,
    liked: result.liked,
    stats
  });

  return {
    ...result,
    token: userToken,
    stats
  };
});
