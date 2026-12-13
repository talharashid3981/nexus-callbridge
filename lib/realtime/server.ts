import type { Server } from "socket.io";
import type {
  AgentStateEvent,
  CallStateEvent,
  ClientToServerEvents,
  RealtimeNotification,
  ServerToClientEvents,
} from "./contracts";
import type { AgentAvailabilityStatus } from "@/models/User";

export type RealtimeServer = Server<
  ClientToServerEvents,
  ServerToClientEvents
>;

export const REALTIME_ONLINE_WINDOW_MS = 60_000;

export function isAgentOnline(lastSeenAt: Date | null | undefined) {
  return Boolean(
    lastSeenAt &&
      Date.now() - lastSeenAt.getTime() < REALTIME_ONLINE_WINDOW_MS,
  );
}

declare global {
  var nexusRealtimeServer: RealtimeServer | undefined;
}

export function setRealtimeServer(server: RealtimeServer) {
  globalThis.nexusRealtimeServer = server;
}

function getRealtimeServer() {
  const server = globalThis.nexusRealtimeServer;
  if (!server) {
    console.error("Socket.IO server is not initialized; realtime event was not sent.");
  }
  return server;
}

export function publishAgentState(
  agentId: string,
  availabilityStatus: AgentAvailabilityStatus,
  isOnline: boolean,
  availabilityUpdatedAt: Date,
) {
  const server = getRealtimeServer();
  if (!server) return;
  const event: AgentStateEvent = {
    agentId,
    availabilityStatus,
    isOnline,
    availabilityUpdatedAt: availabilityUpdatedAt.toISOString(),
  };
  server.to("supervisors").emit("agent:state", event);
  server.to(`user:${agentId}`).emit("agent:state", event);
}

export function publishCallState(
  call: Omit<CallStateEvent, "updatedAt">,
) {
  const server = getRealtimeServer();
  if (!server) return;
  const event: CallStateEvent = {
    ...call,
    updatedAt: new Date().toISOString(),
  };
  server.to("supervisors").emit("call:updated", event);
  if (event.agentId) {
    server.to(`user:${event.agentId}`).emit("call:updated", event);
  }
}

export function publishNotification(
  userId: string,
  notification: RealtimeNotification,
) {
  const server = getRealtimeServer();
  if (!server) return;
  server.to(`user:${userId}`).emit("notification", notification);
}

export function disconnectRealtimeUser(userId: string) {
  const server = getRealtimeServer();
  if (!server) return;
  server.in(`user:${userId}`).disconnectSockets(true);
}
