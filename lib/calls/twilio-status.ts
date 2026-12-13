import {
  getCallOutcomeFromStatus,
  type CallStatus,
} from "@/lib/calls/constants";
import { releaseAgentAfterCall } from "@/lib/calls/availability";
import { notifyCallLifecycle } from "@/lib/notifications/service";
import { publishCallState } from "@/lib/realtime/server";
import CallRecording, {
  type CallRecordingStatus,
} from "@/models/CallRecording";
import Call from "@/models/Call";

const terminalStatuses = [
  "Completed",
  "Busy",
  "No Answer",
  "Missed",
  "Rejected",
  "Failed",
] satisfies CallStatus[];

function isTerminal(status: CallStatus) {
  return terminalStatuses.some((terminalStatus) => terminalStatus === status);
}

export async function updateTwilioCallStatus(
  parameters: Record<string, string>,
  source: "status" | "dial",
) {
  const callSid =
    source === "dial"
      ? parameters.DialCallSid ?? parameters.CallSid
      : parameters.CallSid;
  const parentCallSid =
    source === "dial"
      ? parameters.CallSid
      : parameters.ParentCallSid;
  if (!callSid) return null;

  const identifiers = [callSid, parentCallSid].filter(
    (value): value is string => Boolean(value),
  );
  const call = await Call.findOne({
    provider: "twilio",
    $or: [
      { externalCallId: { $in: identifiers } },
      { providerLegCallId: { $in: identifiers } },
    ],
  });
  if (!call || call.source !== "provider") return null;

  const rawStatus =
    source === "dial"
      ? parameters.DialCallStatus
      : parameters.CallStatus;
  let status: CallStatus | null = null;
  if (rawStatus === "initiated" || rawStatus === "ringing") {
    status = "Ringing";
  } else if (rawStatus === "answered" || rawStatus === "in-progress") {
    status = "Answered";
  } else if (rawStatus === "completed") {
    status = "Completed";
  } else if (rawStatus === "busy") {
    status = "Busy";
  } else if (rawStatus === "no-answer") {
    status = call.direction === "Incoming" ? "Missed" : "No Answer";
  } else if (rawStatus === "failed") {
    status = "Failed";
  } else if (rawStatus === "canceled") {
    status = call.direction === "Incoming" ? "Missed" : "No Answer";
  }
  if (isTerminal(call.status)) {
    await releaseAgentAfterCall(call._id, call.agentId);
    await notifyCallLifecycle(call);
    return call;
  }
  if (!status) return call;
  if (call.status === "Answered" && status === "Ringing") return call;

  const now = new Date();
  const answeredAt = call.answeredAt ??
    (status === "Answered" ? now : undefined);
  const endedAt = isTerminal(status) ? now : undefined;
  const callDuration = Number.parseInt(
    source === "dial"
      ? parameters.DialCallDuration ?? ""
      : parameters.CallDuration ?? "",
    10,
  );
  const durationSeconds =
    status === "Completed" && Number.isFinite(callDuration)
      ? Math.max(0, callDuration)
      : status === "Completed" && answeredAt
        ? Math.max(0, Math.floor((now.getTime() - answeredAt.getTime()) / 1000))
        : call.durationSeconds;
  const failureReason =
    status === "Busy"
      ? "The destination was busy."
      : status === "No Answer" || status === "Missed"
        ? "The call was not answered."
        : status === "Failed"
          ? (parameters.ErrorMessage || "").trim().slice(0, 1000) ||
            (parameters.ErrorCode
              ? `Twilio could not connect the call (error ${parameters.ErrorCode}).`
              : "Twilio could not connect the call.")
          : undefined;

  const update: Record<string, unknown> = {
    $set: {
      status,
      ...(isTerminal(status)
        ? { callOutcome: getCallOutcomeFromStatus(status) }
        : {}),
      ...(answeredAt ? { answeredAt } : {}),
      ...(endedAt ? { endedAt } : {}),
      durationSeconds,
      ...(failureReason ? { failureReason } : {}),
      ...(callSid !== call.externalCallId
        ? { providerLegCallId: callSid }
        : {}),
    },
  };
  if (status === "Missed") {
    (update.$set as Record<string, unknown>).missedAt = now;
  }
  const updated = await Call.findOneAndUpdate(
    {
      _id: call._id,
      status: { $nin: terminalStatuses.filter((item) => item !== status) },
    },
    update,
    { new: true },
  );
  if (updated && isTerminal(updated.status)) {
    await releaseAgentAfterCall(updated._id, updated.agentId);
  }
  if (updated) {
    await notifyCallLifecycle(updated);
    publishCallState({
      callId: updated._id.toString(),
      customerId: updated.customerId?.toString() ?? null,
      agentId: updated.agentId?.toString() ?? null,
      direction: updated.direction,
      status: updated.status,
    });
  }
  return updated ?? call;
}

export async function updateTwilioRecording(
  parameters: Record<string, string>,
) {
  const callSid = parameters.CallSid;
  const status = parameters.RecordingStatus as CallRecordingStatus | undefined;
  if (
    !callSid ||
    !/^CA[a-f\d]{32}$/i.test(callSid) ||
    !status ||
    !["in-progress", "completed", "absent"].includes(status)
  ) {
    return false;
  }
  const ids = [callSid, parameters.ParentCallSid].filter(
    (value): value is string => Boolean(value),
  );
  const call = await Call.findOne(
    {
      source: "provider",
      provider: "twilio",
      $or: [
        { externalCallId: { $in: ids } },
        { providerLegCallId: { $in: ids } },
      ],
    },
  );
  if (!call || call.source !== "provider") return false;

  const recordingSid = parameters.RecordingSid;
  if (
    (recordingSid && !/^RE[a-f\d]{32}$/i.test(recordingSid)) ||
    (status === "completed" && !recordingSid)
  ) {
    return false;
  }
  const rawDuration = parameters.RecordingDuration;
  const durationSeconds =
    rawDuration && /^\d+$/.test(rawDuration)
      ? Number(rawDuration)
      : undefined;
  const rawStartedAt = parameters.RecordingStartTime;
  const parsedStartedAt = rawStartedAt ? new Date(rawStartedAt) : undefined;
  const startedAt =
    parsedStartedAt && !Number.isNaN(parsedStartedAt.getTime())
      ? parsedStartedAt
      : call.answeredAt ?? call.startedAt;
  const completedAt =
    status === "completed"
      ? new Date(
          startedAt && durationSeconds !== undefined && Number.isSafeInteger(durationSeconds)
            ? startedAt.getTime() + durationSeconds * 1000
            : Date.now(),
        )
      : undefined;
  const metadata: Partial<{
    providerRecordingSid: string;
    status: CallRecordingStatus;
    durationSeconds: number;
    startedAt: Date;
    completedAt: Date;
    retentionPolicy: "indefinite";
  }> = {
    status,
    retentionPolicy: "indefinite",
    ...(recordingSid ? { providerRecordingSid: recordingSid } : {}),
    ...(durationSeconds !== undefined && Number.isSafeInteger(durationSeconds)
      ? { durationSeconds }
      : {}),
    ...(startedAt ? { startedAt } : {}),
    ...(completedAt ? { completedAt } : {}),
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await CallRecording.findOne({ callId: call._id });
    if (
      existing?.status === "deleted" ||
      (existing &&
        status !== "completed" &&
        existing.status !== "in-progress") ||
      (existing?.status === "absent" && status === "in-progress")
    ) {
      return true;
    }

    if (!existing) {
      try {
        await CallRecording.create({
          callId: call._id,
          provider: "twilio",
          ...metadata,
        });
        return true;
      } catch (error) {
        if (
          typeof error !== "object" ||
          error === null ||
          !("code" in error) ||
          error.code !== 11000
        ) {
          throw error;
        }
        continue;
      }
    }

    const updated = await CallRecording.findOneAndUpdate(
      { _id: existing._id, status: existing.status },
      { $set: metadata },
      { new: true, runValidators: true },
    );
    if (updated) return true;
  }

  return false;
}

