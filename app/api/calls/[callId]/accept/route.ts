import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { notifyCallLifecycle } from "@/lib/notifications/service";
import { publishCallState } from "@/lib/realtime/server";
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
  });
  if (!call) {
    return NextResponse.json({ message: "Call not found" }, { status: 404 });
  }
  if (!user.activeCallId?.equals(call._id)) {
    return NextResponse.json(
      { message: "This call is not assigned to your active session" },
      { status: 409 },
    );
  }
  if (call.status === "Answered") {
    return NextResponse.json({ message: "Call accepted", callId: call._id.toString() });
  }
  if (call.status !== "Ringing") {
    return NextResponse.json({ message: "This call can no longer be accepted" }, { status: 409 });
  }

  const answeredAt = new Date();
  const updatedCall = await Call.findOneAndUpdate(
    { _id: call._id, status: "Ringing" },
    { $set: { status: "Answered", answeredAt } },
    { new: true },
  );
  if (!updatedCall) {
    const currentCall = await Call.findById(call._id).select("status");
    if (currentCall?.status !== "Answered") {
      return NextResponse.json(
        { message: "This call can no longer be accepted" },
        { status: 409 },
      );
    }
  }
  if (updatedCall) {
    await notifyCallLifecycle(updatedCall);
    publishCallState({
      callId: updatedCall._id.toString(),
      customerId: updatedCall.customerId?.toString() ?? null,
      agentId: updatedCall.agentId?.toString() ?? null,
      direction: updatedCall.direction,
      status: updatedCall.status,
    });
  }
  return NextResponse.json({
    message: "Call accepted",
    callId: call._id.toString(),
  });
}
