import { getTop10, getStats } from '../db';
import { beers, bars, seasons } from '../data';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const season = query.season as string | undefined;

  const [top10, stats] = await Promise.all([
    getTop10(season),
    getStats()
  ]);

  return { top10, stats, beers, bars, seasons };
});
