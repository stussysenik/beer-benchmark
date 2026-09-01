import { getAllBars, getBeersByBar } from '../db';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const barId = query.barId as string | undefined;

  if (barId) {
    const beers = await getBeersByBar(Number(barId));
    return { beers };
  }

  return { bars: await getAllBars() };
});
