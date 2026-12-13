import mongoose from "mongoose";
import type { AuthenticatedUser } from "@/lib/auth/session";
import Call from "@/models/Call";
import Customer from "@/models/Customer";

export async function findAccessibleCall(
  callId: string,
  user: AuthenticatedUser,
) {
  if (!mongoose.isValidObjectId(callId)) {
    return { call: null, error: "invalid-id" as const };
  }

  const call = await Call.findOne({
    _id: callId,
    source: { $ne: "simulation" },
  });
  if (!call) {
    return { call: null, error: "not-found" as const };
  }

  if (user.role === "agent") {
    const handledByAgent = call.agentId?.equals(user._id) ?? false;
    const customerAssignedToAgent = call.customerId
      ? await Customer.exists({
          _id: call.customerId,
          assignedAgent: user._id,
        })
      : null;
    if (!handledByAgent && !customerAssignedToAgent) {
      return { call: null, error: "not-found" as const };
    }
  }

  return { call, error: null };
}
