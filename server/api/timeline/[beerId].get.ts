import { getBeerTimeline } from '../../db';

export default defineEventHandler((event) => {
  const beerId = Number(getRouterParam(event, 'beerId'));
  return { timeline: getBeerTimeline(beerId) };
});
