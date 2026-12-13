import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { activeCallStatuses } from "@/lib/calls/constants";
import AgentActivity from "@/models/AgentActivity";
import { isAgentOnline, publishAgentState } from "@/lib/realtime/server";
import { getEffectiveAgentAvailabilityStatus } from "@/lib/realtime/availability";
import Call from "@/models/Call";
import User from "@/models/User";

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }
  if (user.role !== "agent") {
    return NextResponse.json({ message: "Agent access required" }, { status: 403 });
  }

  const isOnline = isAgentOnline(user.realtimeLastSeenAt);
  return NextResponse.json(
    {
      user: {
        availabilityStatus: getEffectiveAgentAvailabilityStatus(
          user.availabilityStatus,
          isOnline,
        ),
        isOnline,
        availabilityUpdatedAt: user.availabilityUpdatedAt ?? user.createdAt,
      },
    },
    { headers: { "Cache-Control": "no-store, private" } },
  );
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }
  if (user.role !== "agent") {
    return NextResponse.json({ message: "Agent access required" }, { status: 403 });
  }
  await connectToDatabase();

  const now = new Date();
  const wasOnline = isAgentOnline(user.realtimeLastSeenAt);
  const previousStatus = user.availabilityStatus ?? "Offline";
  let updatedUser = null;
  const activeCall = user.activeCallId
    ? await Call.exists({
        _id: user.activeCallId,
        agentId: user._id,
        source: { $ne: "simulation" },
        status: { $in: activeCallStatuses },
      })
    : null;
  if (activeCall && user.activeCallId) {
    updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        role: "agent",
        isActive: true,
        activeCallId: user.activeCallId,
      },
      {
        $set: {
          ...(previousStatus === "On Call"
            ? {}
            : { availabilityStatus: "On Call", availabilityUpdatedAt: now }),
          realtimeLastSeenAt: now,
        },
      },
      { new: true },
    );
  } else if (user.activeCallId || previousStatus === "On Call") {
    await User.findOneAndUpdate(
      {
        _id: user._id,
        role: "agent",
        isActive: true,
        availabilityStatus: previousStatus,
        activeCallId: user.activeCallId ?? null,
      },
      {
        $set: {
          ...(previousStatus === "On Call"
            ? { availabilityStatus: "Offline", availabilityUpdatedAt: now }
            : {}),
          realtimeLastSeenAt: now,
        },
        $unset: { activeCallId: 1 },
      },
    );
  }
  if (!updatedUser) {
    updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        role: "agent",
        isActive: true,
        availabilityStatus: { $in: ["Offline", null] },
        activeCallId: null,
      },
      {
        $set: {
          availabilityStatus: "Available",
          availabilityUpdatedAt: now,
          realtimeLastSeenAt: now,
        },
      },
      { new: true },
    );
  }
  if (!updatedUser) {
    updatedUser = await User.findOneAndUpdate(
      { _id: user._id, role: "agent", isActive: true },
      { $set: { realtimeLastSeenAt: now } },
      { new: true },
    );
  }
  if (!updatedUser) {
    return NextResponse.json(
      { message: "The agent account is no longer active" },
      { status: 409 },
    );
  }

  const nextStatus = updatedUser.availabilityStatus ?? "Offline";
  if (previousStatus !== nextStatus) {
    await AgentActivity.create({
      agentId: updatedUser._id,
      actorId: updatedUser._id,
      actorName: updatedUser.name,
      action: "availability_changed",
      previousValue: previousStatus,
      newValue: nextStatus,
    });
  }

  if (!wasOnline || previousStatus !== nextStatus) {
    publishAgentState(
      updatedUser._id.toString(),
      nextStatus,
      true,
      updatedUser.availabilityUpdatedAt ?? updatedUser.updatedAt ?? now,
    );
  }

  return NextResponse.json({
    user: {
      availabilityStatus: getEffectiveAgentAvailabilityStatus(nextStatus, true),
      isOnline: true,
      availabilityUpdatedAt:
        updatedUser.availabilityUpdatedAt ?? updatedUser.updatedAt ?? now,
    },
  });
}
