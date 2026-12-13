import type { AgentAvailabilityStatus } from "@/models/User";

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
