import { getRecentLikes } from '../db';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const limit = Math.min(parseInt(query.limit as string) || 20, 50);
  return { activity: await getRecentLikes(limit) };
});
