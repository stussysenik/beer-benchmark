import { getTop10 } from '../db';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const season = query.season as string | undefined;
  return { top10: await getTop10(season) };
});
