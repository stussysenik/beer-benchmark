import { getRecentLikes } from '../db';

export default defineEventHandler((event) => {
  const query = getQuery(event);
  const limit = Math.min(parseInt(query.limit as string) || 20, 50);
  return { activity: getRecentLikes(limit) };
});
