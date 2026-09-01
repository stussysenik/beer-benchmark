import { getAllBeers, getStats, getTop10 } from '../db';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const season = query.season as string | undefined;
  const limit = Math.min(parseInt(query.limit as string) || 30, 100);
  const offset = parseInt(query.offset as string) || 0;

  const [beers, stats, top10] = await Promise.all([
    getAllBeers().then(b => b.slice(offset, offset + limit)),
    getStats(),
    getTop10(season)
  ]);

  return { beers, stats, top10 };
});
