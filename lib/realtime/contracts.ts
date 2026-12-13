import type { AgentAvailabilityStatus } from "@/models/User";
import type { NotificationType } from "@/models/Notification";

export interface AgentStateEvent {
  agentId: string;
  availabilityStatus: AgentAvailabilityStatus;
  isOnline: boolean;
  availabilityUpdatedAt: string;
}

export interface CallStateEvent {
  callId: string;
  customerId: string | null;
  agentId: string | null;
  direction: "Incoming" | "Outgoing";
  status: string;
  updatedAt: string;
}

export interface RealtimeNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  href: string | null;
  createdAt: string;
}

export type ClientToServerEvents = Record<never, never>;

export interface ServerToClientEvents {
  "agent:state": (event: AgentStateEvent) => void;
  "call:updated": (event: CallStateEvent) => void;
  notification: (event: RealtimeNotification) => void;
}
