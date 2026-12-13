import type { Types } from "mongoose";
import Notification, {
  type NotificationRecord,
  type NotificationType,
} from "@/models/Notification";
import Call, { type CallRecord } from "@/models/Call";
import Customer from "@/models/Customer";
import User from "@/models/User";
import { publishNotification } from "@/lib/realtime/server";

type NotificationInput = Pick<
  NotificationRecord,
  "type" | "title" | "message" | "href" | "dedupeKey" | "createdBy"
> & {
  userId?: Types.ObjectId | string;
  recipientEmail?: string;
};

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export async function createNotification(input: NotificationInput) {
  if (Boolean(input.userId) === Boolean(input.recipientEmail?.trim())) {
    throw new Error("A notification requires exactly one recipient.");
  }
  await Notification.init();
  const record = {
    ...(input.userId ? { userId: input.userId } : {}),
    ...(input.recipientEmail
      ? { recipientEmail: input.recipientEmail.trim().toLowerCase() }
      : {}),
    type: input.type,
    title: input.title,
    message: input.message,
    ...(input.href ? { href: input.href } : {}),
    ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
    ...(input.createdBy ? { createdBy: input.createdBy } : {}),
    createdAt: new Date(),
  };

  let notification;
  if (input.dedupeKey) {
    try {
      const result = await Notification.updateOne(
        { dedupeKey: input.dedupeKey },
        { $setOnInsert: record },
        { upsert: true, setDefaultsOnInsert: true },
      );
      if (result.upsertedCount === 0) return null;
      notification = await Notification.findOne({
        dedupeKey: input.dedupeKey,
      });
      if (!notification) {
        throw new Error("Created notification could not be retrieved.");
      }
    } catch (error) {
      if (isDuplicateKeyError(error)) return null;
      throw error;
    }
  } else {
    notification = await Notification.create(record);
  }

  if (notification.userId) {
    publishNotification(notification.userId.toString(), {
      id: notification._id.toString(),
      type: notification.type,
      title: notification.title,
      message: notification.message,
      href: notification.href ?? null,
      createdAt: notification.createdAt?.toISOString() ?? new Date().toISOString(),
    });
  }
  return notification;
}

export async function notifyUsers(
  userIds: readonly (Types.ObjectId | string)[],
  notification: Omit<NotificationInput, "userId" | "recipientEmail" | "dedupeKey"> & {
    dedupeKey?: string;
  },
) {
  const uniqueIds = [...new Set(userIds.map((id) => id.toString()))];
  return Promise.all(
    uniqueIds.map((userId) =>
      createNotification({
        ...notification,
        userId,
        ...(notification.dedupeKey
          ? { dedupeKey: `${notification.dedupeKey}:${userId}` }
          : {}),
      }),
    ),
  );
}

export async function notifyIncomingCall(
  agentId: Types.ObjectId | string,
  callId: Types.ObjectId | string,
  callerNumber: string,
) {
  return createNotification({
    userId: agentId,
    type: "incoming_call",
    title: "Incoming call",
    message: `Incoming call from ${callerNumber}`,
    href: `/dashboard/calls/${encodeURIComponent(callId.toString())}`,
    dedupeKey: `incoming-call:${callId}:${agentId}`,
  });
}

export async function notifyCustomerAssigned(
  agentId: Types.ObjectId | string,
  customerId: Types.ObjectId | string,
  customerName: string,
  dedupeKey: string,
) {
  return createNotification({
    userId: agentId,
    type: "customer_assignment",
    title: "Customer assigned to you",
    message: `${customerName || "A customer"} has been assigned to you.`,
    href: `/dashboard/customers/${encodeURIComponent(customerId.toString())}`,
    dedupeKey,
  });
}

type CallLifecycleRecord = Pick<
  CallRecord,
  | "customerId"
  | "agentId"
  | "createdBy"
  | "direction"
  | "status"
  | "callerNumber"
  | "receiverNumber"
> & { _id: Types.ObjectId };

export async function notifyCallLifecycle(call: CallLifecycleRecord) {
  if (call.direction === "Incoming" && call.status === "Ringing") return;

  const customer = call.customerId
    ? await Customer.findById(call.customerId)
        .select("fullName assignedAgent")
        .lean()
    : null;
  const agentIds = [
    call.agentId,
    call.createdBy,
    customer?.assignedAgent,
  ].filter((id): id is Types.ObjectId => Boolean(id));
  const [agents, supervisors] = await Promise.all([
    agentIds.length
      ? User.find({
          _id: { $in: agentIds },
          role: "agent",
          isActive: true,
        })
          .select("_id")
          .lean()
      : [],
    User.find({ role: "supervisor", isActive: true }).select("_id").lean(),
  ]);
  const recipients = [
    ...agents.map((agent) => agent._id),
    ...supervisors.map((supervisor) => supervisor._id),
  ];
  const otherPartyNumber =
    call.direction === "Outgoing" ? call.receiverNumber : call.callerNumber;
  const customerName = customer?.fullName || otherPartyNumber || "Customer";
  const type: NotificationType =
    call.status === "Missed"
      ? "missed_call"
      : call.status === "Completed"
        ? "call_completed"
        : "call_status";
  const title =
    type === "missed_call"
      ? "Missed call"
      : type === "call_completed"
        ? "Call completed"
        : "Call status updated";
  const message =
    type === "missed_call"
        ? `The call with ${customerName} was missed.`
      : type === "call_completed"
          ? `The call with ${customerName} was completed.`
          : `${call.direction} call with ${customerName} is ${call.status.toLowerCase()}.`;

  await notifyUsers(recipients, {
    type,
    title,
    message,
    href: `/dashboard/calls/${encodeURIComponent(call._id.toString())}`,
    dedupeKey: `call-event:${call._id}:${call.status}`,
  });
}

export async function notifyAgentOffline(
  agentId: Types.ObjectId | string,
  agentName: string,
  transitionAt: Date,
) {
  const supervisors = await User.find({
    role: "supervisor",
    isActive: true,
  })
    .select("_id")
    .lean();
  await notifyUsers(
    supervisors.map((supervisor) => supervisor._id),
    {
      type: "agent_offline",
      title: "Agent went offline",
      message: `${agentName} is now offline.`,
      href: "/dashboard/agents",
      dedupeKey: `agent-offline:${agentId}:${transitionAt.getTime()}`,
    },
  );
}

export async function processDueFollowUpNotifications() {
  const now = new Date();
  let createdCount = 0;
  let lastCallId: Types.ObjectId | undefined;

  while (true) {
    const calls = await Call.find({
      source: { $ne: "simulation" },
      followUpRequired: true,
      followUpAt: { $lte: now },
      followUpNotifiedAt: { $exists: false },
      customerId: { $exists: true },
      status: { $nin: ["Initiated", "Ringing", "Answered"] },
      ...(lastCallId ? { _id: { $gt: lastCallId } } : {}),
    })
      .select("_id customerId agentId followUpAt")
      .sort({ _id: 1 })
      .limit(100)
      .lean();
    if (!calls.length) break;

    const customerIds = [
      ...new Set(
        calls.flatMap((call) =>
          call.customerId ? [call.customerId.toString()] : [],
        ),
      ),
    ];
    const customers = await Customer.find({ _id: { $in: customerIds } })
      .select("_id fullName assignedAgent")
      .lean();
    const customersById = new Map(
      customers.map((customer) => [customer._id.toString(), customer]),
    );

    for (const call of calls) {
      if (!call.customerId) continue;
      const customer = customersById.get(call.customerId.toString());
      const agentId = call.agentId ?? customer?.assignedAgent;
      if (!agentId || !call.followUpAt) continue;

      const notification = await createNotification({
        userId: agentId,
        type: "follow_up",
        title: "Follow-up reminder",
        message: `Follow-up with ${customer?.fullName || "your customer"} is due.`,
        href: `/dashboard/calls/${encodeURIComponent(call._id.toString())}`,
        dedupeKey: `follow-up:${call._id}:${call.followUpAt.getTime()}`,
      });
      if (notification) createdCount += 1;
      await Call.updateOne(
        {
          _id: call._id,
          followUpRequired: true,
          followUpAt: call.followUpAt,
          followUpNotifiedAt: { $exists: false },
        },
        { $set: { followUpNotifiedAt: new Date() } },
        { timestamps: false },
      );
    }

    lastCallId = calls[calls.length - 1]._id;
  }

  return createdCount;
}
