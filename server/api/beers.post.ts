import { addBeer } from '../db';
import { broadcast } from '../events';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.name || !body.brewery) {
    throw createError({ statusCode: 400, message: 'name and brewery are required' });
  }

  const beer = addBeer(body);

  // Broadcast to all connected SSE clients
  broadcast('new_beer', { beer });

  return beer;
});
