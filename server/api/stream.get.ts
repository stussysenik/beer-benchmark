import { addClient, removeClient, clientCount } from '../events';
import { getStats, getAllBeers } from '../db';

export default defineEventHandler((event) => {
  setResponseStatus(event, 200);
  setHeader(event, 'Content-Type', 'text/event-stream');
  setHeader(event, 'Cache-Control', 'no-cache');
  setHeader(event, 'Connection', 'keep-alive');

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();

      const send = (data: string) => {
        controller.enqueue(encoder.encode(data));
      };

      const clientId = crypto.randomUUID();

      // Send initial state
      send(`event: init\ndata: ${JSON.stringify({
        stats: getStats(),
        beers: getAllBeers().slice(0, 10),
        clients: clientCount()
      })}\n\n`);

      // Register client for broadcasts
      const client = {
        id: clientId,
        write: send
      };
      addClient(client);

      // Heartbeat
      const heartbeat = setInterval(() => {
        send(`: ping\n\n`);
      }, 20000);

      // Cleanup on close
      event.node.req.on('close', () => {
        clearInterval(heartbeat);
        removeClient(client);
      });
    }
  });

  return stream;
});
