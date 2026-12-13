import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { releaseAgentAfterCall } from "@/lib/calls/availability";
import { notifyCallLifecycle } from "@/lib/notifications/service";
import { publishCallState } from "@/lib/realtime/server";
import { getVoiceProvider } from "@/lib/calls/providers";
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
    direction: "Incoming",
    agentId: user._id,
    status: "Ringing",
  });
  if (!call || !user.activeCallId?.equals(call._id)) {
    return NextResponse.json(
      { message: "This incoming call is no longer available" },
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
  if (call.externalCallId) {
    try {
      await provider.terminateCall(call.externalCallId);
    } catch (error) {
      console.error("Twilio could not reject the incoming call", error);
      return NextResponse.json(
        { message: "Twilio could not reject this call. Please try again." },
        { status: 502 },
      );
    }
  }
  const rejectedAt = new Date();
  const updated = await Call.findOneAndUpdate(
    { _id: call._id, status: "Ringing" },
    {
      $set: {
        status: "Rejected",
        callOutcome: "Rejected",
        rejectedAt,
        endedAt: rejectedAt,
      },
    },
    { new: true },
  );
  if (!updated) {
    return NextResponse.json(
      { message: "This incoming call is no longer available" },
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
  return NextResponse.json({ message: "Call rejected" });
}
