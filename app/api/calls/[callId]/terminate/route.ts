import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { releaseAgentAfterCall } from "@/lib/calls/availability";
import { notifyCallLifecycle } from "@/lib/notifications/service";
import { publishCallState } from "@/lib/realtime/server";
import { getVoiceProvider } from "@/lib/calls/providers";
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

  const { callId } = await context.params;
  if (!mongoose.isValidObjectId(callId)) {
    return NextResponse.json({ message: "Invalid call ID" }, { status: 400 });
  }
  const call = await Call.findOne({
    _id: callId,
    source: "provider",
    provider: "twilio",
  });
  if (!call) {
    return NextResponse.json({ message: "Call not found" }, { status: 404 });
  }
  if (!call.agentId?.equals(user._id)) {
    return NextResponse.json({ message: "Call access denied" }, { status: 403 });
  }
  if (!activeCallStatuses.includes(call.status as (typeof activeCallStatuses)[number])) {
    return NextResponse.json({ message: "This call has already ended" }, { status: 409 });
  }
  if (!call.externalCallId && call.direction === "Outgoing") {
    const endedAt = new Date();
    const updated = await Call.findOneAndUpdate(
      {
        _id: call._id,
        agentId: user._id,
        status: { $in: activeCallStatuses },
        $or: [
          { externalCallId: { $exists: false } },
          { externalCallId: "" },
        ],
      },
      {
        $set: {
          status: "Rejected",
          callOutcome: "Rejected",
          rejectedAt: endedAt,
          endedAt,
        },
      },
      { new: true },
    );
    if (!updated) {
      return NextResponse.json(
        { message: "The call is connecting. Try ending it again shortly." },
        { status: 409 },
      );
    }
    await releaseAgentAfterCall(updated._id, updated.agentId);
    await notifyCallLifecycle(updated);
    publishCallState({
      callId: updated._id.toString(),
      customerId: updated.customerId?.toString() ?? null,
      agentId: updated.agentId?.toString() ?? null,
      direction: updated.direction,
      status: updated.status,
    });
    return NextResponse.json({
      message: "Call canceled",
      callId: updated._id.toString(),
      endedAt,
      durationSeconds: 0,
    });
  }
  if (!call.externalCallId) {
    return NextResponse.json(
      { message: "Twilio has not connected this call yet. Try again shortly." },
      { status: 409 },
    );
  }
  const provider = getVoiceProvider();
  if (!provider) {
    return NextResponse.json(
      { message: "Twilio Voice is not configured on the server" },
      { status: 503 },
    );
  }
  try {
    await provider.terminateCall(call.externalCallId);
  } catch (error) {
    console.error("Twilio could not terminate the call", error);
    return NextResponse.json(
      { message: "Twilio could not end this call. Please try again." },
      { status: 502 },
    );
  }

  const endedAt = new Date();
  const durationSeconds = call.answeredAt
    ? Math.max(0, Math.floor((endedAt.getTime() - call.answeredAt.getTime()) / 1000))
    : 0;
  const updated = await Call.findOneAndUpdate(
    { _id: call._id, status: { $in: activeCallStatuses } },
    {
      $set: {
        status: "Completed",
        callOutcome: "Reached",
        endedAt,
        durationSeconds,
      },
    },
    { new: true },
  );
  if (updated) await releaseAgentAfterCall(updated._id, updated.agentId);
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
  return NextResponse.json({
    message: "Call ended",
    callId: call._id.toString(),
    endedAt,
    durationSeconds,
  });
}
