import { verify } from "jsonwebtoken";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import {
  disconnectRealtimeUser,
  isAgentOnline,
  publishAgentState,
} from "@/lib/realtime/server";
import AgentActivity from "@/models/AgentActivity";
import User from "@/models/User";

const accountStatusSchema = z.object({
  isActive: z.boolean(),
});

async function getCurrentUser(request: NextRequest) {
  const token = request.cookies.get("cb_session")?.value;
  const secret = process.env.JWT_SECRET;

  if (!token || !secret) {
    return null;
  }

  let userId: string;

  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });

    if (typeof payload === "string" || typeof payload.sub !== "string") {
      return null;
    }

    userId = payload.sub;
  } catch {
    return null;
  }

  await connectToDatabase();
  const user = await User.findById(userId);
  return user?.isActive ? user : null;
}

type RouteContext = { params: Promise<{ userId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  const currentUser = await getCurrentUser(request);

  if (!currentUser) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }

  if (currentUser.role !== "supervisor") {
    return NextResponse.json(
      { message: "Supervisor access required" },
      { status: 403 },
    );
  }

  const { userId } = await context.params;

  if (!mongoose.isValidObjectId(userId)) {
    return NextResponse.json({ message: "Invalid user ID" }, { status: 400 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = accountStatusSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "isActive must be a boolean" },
      { status: 400 },
    );
  }

  let targetUser = await User.findById(userId);

  if (!targetUser) {
    return NextResponse.json({ message: "User not found" }, { status: 404 });
  }
  if (
    !parsed.data.isActive &&
    targetUser.role === "supervisor" &&
    targetUser.isActive
  ) {
    const activeSupervisorCount = await User.countDocuments({
      role: "supervisor",
      isActive: true,
    });

    if (activeSupervisorCount <= 1) {
      return NextResponse.json(
        { message: "The last active supervisor cannot be deactivated" },
        { status: 409 },
      );
    }
  }

  const previousStatus = targetUser.isActive;
  const previousAvailability = targetUser.availabilityStatus;
  if (
    targetUser.role === "agent" &&
    previousStatus &&
    !parsed.data.isActive
  ) {
    const updatedUser = await User.findOneAndUpdate(
      { _id: targetUser._id, isActive: true, activeCallId: null },
      {
        $set: {
          isActive: false,
          availabilityStatus: "Offline",
          availabilityUpdatedAt: new Date(),
        },
        $unset: { voiceDeviceRegisteredAt: 1, realtimeLastSeenAt: 1 },
      },
      { new: true },
    );
    if (!updatedUser) {
      return NextResponse.json(
        {
          message:
            "The agent status changed or an active call started. Refresh and try again.",
        },
        { status: 409 },
      );
    }
    targetUser = updatedUser;
  } else {
    targetUser.isActive = parsed.data.isActive;
    await targetUser.save();
  }

  if (targetUser.role === "agent" && previousStatus !== targetUser.isActive) {
    await AgentActivity.create({
      agentId: targetUser._id,
      actorId: currentUser._id,
      actorName: currentUser.name,
      action: targetUser.isActive ? "account_activated" : "account_deactivated",
      previousValue: previousStatus ? "Active" : "Inactive",
      newValue: targetUser.isActive ? "Active" : "Inactive",
    });
  }
  if (
    targetUser.role === "agent" &&
    previousAvailability !== targetUser.availabilityStatus
  ) {
    await AgentActivity.create({
      agentId: targetUser._id,
      actorId: currentUser._id,
      actorName: currentUser.name,
      action: "availability_changed",
      previousValue: previousAvailability,
      newValue: targetUser.availabilityStatus,
    });
  }
  if (targetUser.role === "agent") {
    if (!targetUser.isActive) {
      disconnectRealtimeUser(targetUser._id.toString());
    }
    publishAgentState(
      targetUser._id.toString(),
      targetUser.availabilityStatus ?? "Offline",
      targetUser.isActive && isAgentOnline(targetUser.realtimeLastSeenAt),
      targetUser.availabilityUpdatedAt ?? targetUser.updatedAt ?? new Date(),
    );
  }

  return NextResponse.json({
    user: {
      id: targetUser._id.toString(),
      name: targetUser.name,
      email: targetUser.email,
      role: targetUser.role,
      isActive: targetUser.isActive,
      availabilityStatus: targetUser.availabilityStatus ?? "Offline",
      availabilityUpdatedAt:
        targetUser.availabilityUpdatedAt ?? targetUser.createdAt,
      isOnline:
        targetUser.isActive && isAgentOnline(targetUser.realtimeLastSeenAt),
    },
  });
}
