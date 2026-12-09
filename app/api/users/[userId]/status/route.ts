import { verify } from "jsonwebtoken";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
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

  const targetUser = await User.findById(userId);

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

  targetUser.isActive = parsed.data.isActive;
  await targetUser.save();

  return NextResponse.json({
    user: {
      id: targetUser._id.toString(),
      name: targetUser.name,
      email: targetUser.email,
      role: targetUser.role,
      isActive: targetUser.isActive,
    },
  });
}
