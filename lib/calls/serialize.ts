import type { HydratedDocument, Types } from "mongoose";
import type { CallRecord } from "@/models/Call";
import Customer from "@/models/Customer";
import CallRecording from "@/models/CallRecording";
import User from "@/models/User";

type CallDocument = HydratedDocument<CallRecord>;
type CallViewer = {
  role: "agent" | "supervisor";
  _id: Types.ObjectId;
};

export async function serializeCalls(
  calls: CallDocument[],
  viewer: CallViewer,
) {
  const customerIds = [
    ...new Set(
      calls.flatMap((call) =>
        call.customerId ? [call.customerId.toString()] : [],
      ),
    ),
  ];
  const agentIds = [
    ...new Set(
      calls.flatMap((call) =>
        [call.agentId, call.createdBy]
          .filter((id): id is Types.ObjectId => Boolean(id))
          .map((id) => id.toString()),
      ),
    ),
  ];
  const recordingCallIds = calls
    .filter(
      (call) =>
        viewer.role === "supervisor" || call.agentId?.equals(viewer._id),
    )
    .map((call) => call._id);
  const [customers, users, recordings] = await Promise.all([
    Customer.find({ _id: { $in: customerIds } })
      .select("fullName email primaryPhone alternatePhone isArchived assignedAgent")
      .lean(),
    User.find({ _id: { $in: agentIds } })
      .select("name email isActive availabilityStatus")
      .lean(),
    CallRecording.find({ callId: { $in: recordingCallIds } })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
  ]);
  const customerById = new Map(
    customers.map((customer) => [customer._id.toString(), customer]),
  );
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const recordingsByCallId = new Map<string, typeof recordings>();
  for (const recording of recordings) {
    const callId = recording.callId.toString();
    const callRecordings = recordingsByCallId.get(callId) ?? [];
    callRecordings.push(recording);
    recordingsByCallId.set(callId, callRecordings);
  }

  return calls.map((call) => {
    const customer = call.customerId
      ? customerById.get(call.customerId.toString())
      : undefined;
    const agent = call.agentId
      ? userById.get(call.agentId.toString())
      : undefined;
    const createdBy = call.createdBy
      ? userById.get(call.createdBy.toString())
      : undefined;
    const canAccessRecordings =
      viewer.role === "supervisor" || call.agentId?.equals(viewer._id) === true;
    const storedRecordings = canAccessRecordings
      ? recordingsByCallId.get(call._id.toString()) ?? []
      : [];
    const callRecordings =
      storedRecordings.length > 0
        ? storedRecordings.map((recording) => ({
            id: recording._id.toString(),
            status: recording.status,
            durationSeconds: recording.durationSeconds ?? null,
            startedAt: recording.startedAt ?? null,
            completedAt: recording.completedAt ?? null,
            retentionPolicy: recording.retentionPolicy,
          }))
        : call.recordingSid && call.recordingUrl
          ? [
              {
                id: "legacy",
                status: "completed" as const,
                durationSeconds: null,
                startedAt: null,
                completedAt: null,
                retentionPolicy: "indefinite" as const,
              },
            ]
          : [];

    return {
      id: call._id.toString(),
      customer: customer
        ? {
            id: customer._id.toString(),
            fullName: customer.fullName || "Unknown caller",
            email: customer.email ?? "",
            primaryPhone: customer.primaryPhone,
            alternatePhone: customer.alternatePhone ?? "",
            isArchived: customer.isArchived,
            assignedAgentId: customer.assignedAgent?.toString() ?? null,
          }
        : null,
      agent: agent
        ? {
            id: agent._id.toString(),
            name: agent.name,
            email: agent.email,
            isActive: agent.isActive,
          }
        : null,
      createdBy: createdBy
        ? {
            id: createdBy._id.toString(),
            name: createdBy.name,
            email: createdBy.email,
          }
        : null,
      direction: call.direction,
      callerNumber: call.callerNumber,
      receiverNumber: call.receiverNumber,
      status: call.status,
      durationSeconds: call.durationSeconds ?? 0,
      startedAt: call.startedAt ?? call.createdAt,
      answeredAt: call.answeredAt ?? null,
      endedAt: call.endedAt ?? null,
      missedAt: call.missedAt ?? null,
      rejectedAt: call.rejectedAt ?? null,
      failureReason: call.failureReason ?? "",
      notes: call.notes ?? "",
      callRegarding: call.callRegarding ?? "",
      callOutcome: call.callOutcome ?? null,
      disposition: call.disposition ?? null,
      followUpRequired: Boolean(call.followUpRequired),
      followUpAt: call.followUpAt ?? null,
      customerFeedback: call.customerFeedback ?? "",
      recordings: callRecordings,
      recordingAvailable: callRecordings.some(
        (recording) => recording.status === "completed",
      ),
      source: call.source,
      createdAt: call.createdAt,
      updatedAt: call.updatedAt,
    };
  });
}
