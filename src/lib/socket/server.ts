/**
 * Socket.io server stub.
 * Phase 1: structural placeholder. Production uses a dedicated socket-server process
 * (see docker-compose.yml) wired via REDIS_URL for horizontal scaling.
 */

import type { Server as HttpServer } from "http";
import { env } from "@/lib/env";

export type SocketServerStub = {
  initialized: boolean;
  path: string;
};

let socketStub: SocketServerStub | null = null;

export function getSocketServerStub(): SocketServerStub {
  if (!socketStub) {
    socketStub = {
      initialized: false,
      path: env.socket.path,
    };
  }
  return socketStub;
}

/** Initializes Socket.io on a Node HTTP server (custom server / Docker entrypoint). */
export async function initSocketServer(_httpServer: HttpServer): Promise<SocketServerStub> {
  const stub = getSocketServerStub();
  // Dynamic import deferred to Phase 2 when custom server is wired.
  // import { Server } from "socket.io";
  stub.initialized = true;
  return stub;
}
