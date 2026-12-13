import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { releaseAgentAfterCall } from "@/lib/calls/availability";
import { notifyCallLifecycle } from "@/lib/notifications/service";
import { publishCallState } from "@/lib/realtime/server";
import { clientCallFailureSchema } from "@/lib/calls/validation";
import { activeCallStatuses } from "@/lib/calls/constants";
import Call from "@/models/Call";

type RouteContext = { params: Promise<{ callId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }
  if (user.role !== "agent") {
    return NextResponse.json({ message: "Agent access required" }, { status: 403 });
  }
  await connectToDatabase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = clientCallFailureSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "A call failure message is required" }, { status: 400 });
  }
  const { callId } = await context.params;
  if (!mongoose.isValidObjectId(callId)) {
    return NextResponse.json({ message: "Invalid call ID" }, { status: 400 });
  }
  const endedAt = new Date();
  const call = await Call.findOneAndUpdate(
    {
      _id: callId,
      source: "provider",
      provider: "twilio",
      agentId: user._id,
      status: { $in: activeCallStatuses },
    },
    {
      $set: {
        status: "Failed",
        callOutcome: "Failed",
        endedAt,
        failureReason: parsed.data.message,
      },
    },
    { new: true },
  );
  if (!call) {
    return NextResponse.json(
      { message: "This call is no longer active or is not assigned to you" },
      { status: 409 },
    );
  }
  await releaseAgentAfterCall(call._id, call.agentId);
  await notifyCallLifecycle(call);
  publishCallState({
    callId: call._id.toString(),
    customerId: call.customerId?.toString() ?? null,
    agentId: call.agentId?.toString() ?? null,
    direction: call.direction,
    status: call.status,
  });
  return NextResponse.json({ message: "Call failure recorded" });
}
