import { addBeer } from '../db';
import { broadcast } from '../events';

interface BeerInput {
  name?: unknown;
  brewery?: unknown;
  style?: unknown;
  abv?: unknown;
  color?: unknown;
  emoji?: unknown;
  location?: unknown;
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event) as BeerInput;

  if (typeof body.name !== 'string' || typeof body.brewery !== 'string') {
    throw createError({ statusCode: 400, message: 'name and brewery are required strings' });
  }

  const beer = addBeer({
    name: body.name,
    brewery: body.brewery,
    style: typeof body.style === 'string' ? body.style : undefined,
    abv: typeof body.abv === 'number' ? body.abv : undefined,
    color: typeof body.color === 'string' ? body.color : undefined,
    emoji: typeof body.emoji === 'string' ? body.emoji : undefined,
    location: typeof body.location === 'string' ? body.location : undefined
  });

  broadcast('new_beer', { beer });
  return beer;
});
