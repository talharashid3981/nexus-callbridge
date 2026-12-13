export const callDirections = ["Incoming", "Outgoing"] as const;
export const callStatuses = [
  "Initiated",
  "Ringing",
  "Answered",
  "Completed",
  "Busy",
  "No Answer",
  "Missed",
  "Rejected",
  "Failed",
] as const;
export const manualCallStatuses = [
  "Completed",
  "Busy",
  "No Answer",
  "Missed",
  "Rejected",
  "Failed",
] as const;
export const callOutcomes = [
  "Reached",
  "No Answer",
  "Busy",
  "Rejected",
  "Failed",
  "Other",
] as const;
export const callDispositions = [
  "Interested",
  "Not Interested",
  "Follow-up Required",
  "No Answer",
  "Resolved",
  "Escalated",
] as const;
export const activeCallStatuses = [
  "Initiated",
  "Ringing",
  "Answered",
] as const;

export type CallDirection = (typeof callDirections)[number];
export type CallStatus = (typeof callStatuses)[number];
export type ManualCallStatus = (typeof manualCallStatuses)[number];
export type CallOutcome = (typeof callOutcomes)[number];
export type CallDisposition = (typeof callDispositions)[number];

export function getCallOutcomeFromStatus(
  status: CallStatus,
): CallOutcome | undefined {
  if (status === "Completed" || status === "Answered") return "Reached";
  if (status === "No Answer" || status === "Missed") return "No Answer";
  if (status === "Busy") return "Busy";
  if (status === "Rejected") return "Rejected";
  if (status === "Failed") return "Failed";
  return undefined;
}
