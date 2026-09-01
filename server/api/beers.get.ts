import { getBeersPaginated, getStats } from '../db';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const limit = Math.min(parseInt(query.limit as string) || 30, 100);
  const offset = parseInt(query.offset as string) || 0;

  return {
    beers: await getBeersPaginated(limit, offset),
    stats: await getStats()
  };
});
