import { verify } from "jsonwebtoken";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import AgentActivity from "@/models/AgentActivity";
import { isAgentOnline, publishAgentState } from "@/lib/realtime/server";
import {
  type AgentAvailabilityStatus,
} from "@/models/User";
import User from "@/models/User";

const availabilitySchema = z
  .object({
    availabilityStatus: z.enum(["Available", "Busy", "Break"]),
  })
  .strict();

export async function PATCH(request: NextRequest) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  const token = request.cookies.get("cb_session")?.value;
  if (!token) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }

  let userId: string;
  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      throw new Error("Invalid session subject");
    }
    userId = payload.sub;
  } catch {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }

  await connectToDatabase();
  const user = await User.findById(userId);
  if (!user?.isActive) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }
  if (user.role !== "agent") {
    return NextResponse.json(
      { message: "Agent access required" },
      { status: 403 },
    );
  }
  if (!isAgentOnline(user.realtimeLastSeenAt)) {
    return NextResponse.json(
      { message: "Your account is Offline. Reconnect before changing availability." },
      { status: 409 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = availabilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Select a valid availability status" },
      { status: 400 },
    );
  }

  const nextStatus: AgentAvailabilityStatus =
    parsed.data.availabilityStatus;
  if (user.activeCallId) {
    return NextResponse.json(
      { message: "Availability is managed automatically while a call is active" },
      { status: 409 },
    );
  }
  const previousStatus = user.availabilityStatus ?? "Offline";
  if (previousStatus !== nextStatus) {
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        isActive: true,
        activeCallId: null,
        availabilityStatus: previousStatus,
      },
      {
        $set: {
          availabilityStatus: nextStatus,
          availabilityUpdatedAt: new Date(),
        },
      },
      { new: true },
    );
    if (!updatedUser) {
      return NextResponse.json(
        { message: "Availability changed. Refresh and try again." },
        { status: 409 },
      );
    }
    await AgentActivity.create({
      agentId: updatedUser._id,
      actorId: updatedUser._id,
      actorName: updatedUser.name,
      action: "availability_changed",
      previousValue: previousStatus,
      newValue: nextStatus,
    });
    user.availabilityStatus = updatedUser.availabilityStatus;
    user.availabilityUpdatedAt = updatedUser.availabilityUpdatedAt;
    publishAgentState(
      updatedUser._id.toString(),
      updatedUser.availabilityStatus ?? "Offline",
      isAgentOnline(updatedUser.realtimeLastSeenAt),
      updatedUser.availabilityUpdatedAt ?? updatedUser.updatedAt,
    );
  }

  return NextResponse.json({
    user: {
      id: user._id.toString(),
      availabilityStatus: user.availabilityStatus,
      availabilityUpdatedAt:
        user.availabilityUpdatedAt ?? user.createdAt,
      isOnline: isAgentOnline(user.realtimeLastSeenAt),
    },
  });
}
