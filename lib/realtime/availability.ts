import type { AgentAvailabilityStatus } from "@/models/User";

export const REALTIME_ONLINE_WINDOW_MS = 60_000;

export function isAgentOnline(lastSeenAt: Date | null | undefined) {
  return Boolean(
    lastSeenAt &&
      Date.now() - lastSeenAt.getTime() < REALTIME_ONLINE_WINDOW_MS,
  );
}

export function getEffectiveAgentAvailabilityStatus(
  availabilityStatus: AgentAvailabilityStatus | undefined,
  isOnline: boolean,
): AgentAvailabilityStatus {
  if (availabilityStatus === "On Call") return "On Call";
  if (!isOnline) return "Offline";
  return !availabilityStatus || availabilityStatus === "Offline"
    ? "Available"
    : availabilityStatus;
}
