// Simple in-process event bus for SSE broadcasting

export interface SseClient {
  id: string;
  write: (data: string) => void;
}

type Listener = (data: string) => void;

const clients = new Set<SseClient>();

export function addClient(client: SseClient): void {
  clients.add(client);
}

export function removeClient(client: SseClient): void {
  clients.delete(client);
}

export function broadcast(event: string, payload: unknown): void {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

export function clientCount(): number {
  return clients.size;
}
