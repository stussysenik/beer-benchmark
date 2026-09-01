import { addClient, removeClient, clientCount, type SseClient } from '../events';
import { getStats, getAllBeers, getTop10, getAllSeasons } from '../db';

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

      const [stats, beers, top10, seasons] = await Promise.all([
        getStats(),
        getAllBeers(),
        getTop10(),
        getAllSeasons()
      ]);

      enqueue(`event: init\ndata: ${JSON.stringify({
        stats,
        beers: beers.slice(0, 20),
        top10,
        seasons,
        clients: clientCount()
      })}\n\n`);

      const client: SseClient = { id: clientId, write: enqueue };
      addClient(client);

      const heartbeat = setInterval(() => {
        enqueue(': ping\n\n');
      }, 20000);

      event.node.req.on('close', () => {
        clearInterval(heartbeat);
        removeClient(client);
      });
    }
  });

  return stream;
});
