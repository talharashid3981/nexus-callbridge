import { verify } from "jsonwebtoken";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import AgentActivity from "@/models/AgentActivity";
import User from "@/models/User";

const profileSchema = z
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

export async function GET(request: NextRequest) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  const user = await getCurrentUser(request);

  if (!user) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      availabilityStatus: user.availabilityStatus ?? "Offline",
      availabilityUpdatedAt:
        user.availabilityUpdatedAt ?? user.createdAt,
    },
  });
}

export async function PATCH(request: NextRequest) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  const user = await getCurrentUser(request);

  if (!user) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "A valid name is required" },
      { status: 400 },
    );
  }

  const previousName = user.name;
  user.name = parsed.data.name;
  await user.save();

  if (user.role === "agent" && previousName !== user.name) {
    await AgentActivity.create({
      agentId: user._id,
      actorId: user._id,
      actorName: user.name,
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
      availabilityStatus: user.availabilityStatus ?? "Offline",
      availabilityUpdatedAt:
        user.availabilityUpdatedAt ?? user.createdAt,
    },
  });
}
