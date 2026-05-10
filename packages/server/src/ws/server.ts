import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import type pino from 'pino';

export interface ClientInfo {
  ws: WebSocket;
  userId?: string;
  orgId?: string;
}

export function setupWebSocket(server: Server, logger: pino.Logger): { wss: WebSocketServer; broadcast: (event: string, payload: any, orgId?: string) => void; clients: Map<WebSocket, ClientInfo> } {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Map<WebSocket, ClientInfo>();

  wss.on('connection', (ws) => {
    clients.set(ws, { ws });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'auth') {
          clients.set(ws, { ws, userId: msg.userId, orgId: msg.orgId });
        }
      } catch { /* ignore */ }
    });

    ws.on('close', () => clients.delete(ws));
  });

  function broadcast(event: string, payload: any, orgId?: string) {
    const message = JSON.stringify({ event, payload });
    for (const [ws, info] of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        if (!orgId || info.orgId === orgId) {
          ws.send(message);
        }
      }
    }
  }

  return { wss, broadcast, clients };
}
