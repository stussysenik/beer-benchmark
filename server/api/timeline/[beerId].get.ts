import { getBeerTimeline } from '../../db';

export default defineEventHandler(async (event) => {
  const beerId = Number(getRouterParam(event, 'beerId'));
  return getBeerTimeline(beerId);
});
