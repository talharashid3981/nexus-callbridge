import { verify } from "jsonwebtoken";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import AgentActivity from "@/models/AgentActivity";
import { isAgentOnline } from "@/lib/realtime/availability";
import { getEffectiveAgentAvailabilityStatus } from "@/lib/realtime/availability";
import User from "@/models/User";

const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
  })
  .strict();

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

export async function GET(request: NextRequest, context: RouteContext) {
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

  const user = await User.findById(userId);

  if (!user || user.role !== "agent") {
    return NextResponse.json({ message: "Agent not found" }, { status: 404 });
  }

  return NextResponse.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      availabilityStatus: getEffectiveAgentAvailabilityStatus(
        user.availabilityStatus,
        isAgentOnline(user.realtimeLastSeenAt),
      ),
      availabilityUpdatedAt:
        user.availabilityUpdatedAt ?? user.createdAt,
      isOnline: isAgentOnline(user.realtimeLastSeenAt),
      createdAt: user.createdAt,
    },
  });
}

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

  const parsed = updateUserSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "A valid name is required" },
      { status: 400 },
    );
  }

  const user = await User.findById(userId);

  if (!user || user.role !== "agent") {
    return NextResponse.json({ message: "Agent not found" }, { status: 404 });
  }

  const previousName = user.name;
  user.name = parsed.data.name;
  await user.save();

  if (previousName !== user.name) {
    await AgentActivity.create({
      agentId: user._id,
      actorId: currentUser._id,
      actorName: currentUser.name,
      action: "profile_updated",
      previousValue: previousName,
      newValue: user.name,
    });
  }

  return NextResponse.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      availabilityStatus: getEffectiveAgentAvailabilityStatus(
        user.availabilityStatus,
        isAgentOnline(user.realtimeLastSeenAt),
      ),
      availabilityUpdatedAt:
        user.availabilityUpdatedAt ?? user.createdAt,
      isOnline: isAgentOnline(user.realtimeLastSeenAt),
    },
  });
}
