import { type SseClient, addClient, removeClient, clientCount } from '../events';
import { getStats, getTop10 } from '../db';
import { beers, bars, seasons, getCurrentSeasonSlug } from '../data';

export default defineEventHandler((event) => {
  setResponseStatus(event, 200);
  setHeader(event, 'Content-Type', 'text/event-stream');
  setHeader(event, 'Cache-Control', 'no-cache');
  setHeader(event, 'Connection', 'keep-alive');

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const enqueue = (data: string): void => {
        controller.enqueue(encoder.encode(data));
      };

      const clientId = crypto.randomUUID();
      const [stats, top10] = await Promise.all([getStats(), getTop10()]);

      enqueue(`event: init\ndata: ${JSON.stringify({
        stats, top10, beers, bars, seasons, clients: clientCount()
      })}\n\n`);

      const client: SseClient = { id: clientId, write: enqueue };
      addClient(client);

      const heartbeat = setInterval(() => enqueue(': ping\n\n'), 20000);

      event.node.req.on('close', () => {
        clearInterval(heartbeat);
        removeClient(client);
      });
    }
  });

  return stream;
});
