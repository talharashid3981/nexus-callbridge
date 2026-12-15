import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import {
  clearAuthAttempt,
  consumeAuthAttempt,
} from "@/lib/security/rate-limit";
import AgentActivity from "@/models/AgentActivity";
import Invitation from "@/models/Invitation";
import User from "@/models/User";

const acceptInvitationSchema = z.object({
  token: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(128),
});

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = acceptInvitationSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "Token, name, or password is invalid" },
      { status: 400 },
    );
  }

  const tokenHash = createHash("sha256")
    .update(parsed.data.token)
    .digest("hex");
  const rateLimit = await consumeAuthAttempt(
    request,
    "invitation-accept",
    tokenHash,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: "Too many invitation attempts. Try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

  await connectToDatabase();
  const now = new Date();
  const invitation = await Invitation.findOne({
    tokenHash,
    acceptedAt: { $exists: false },
    expiresAt: { $gt: now },
  });

  if (!invitation) {
    return NextResponse.json(
      { message: "Invitation is invalid, expired, or already used" },
      { status: 400 },
    );
  }

  if (await User.exists({ email: invitation.email })) {
    return NextResponse.json(
      { message: "An account already exists for this email" },
      { status: 409 },
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  let user;

  try {
    user = await User.create({
      name: parsed.data.name,
      email: invitation.email,
      passwordHash,
      role: "agent",
      isActive: true,
      availabilityStatus: "Offline",
      availabilityUpdatedAt: now,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { message: "An account already exists for this email" },
        { status: 409 },
      );
    }
    throw error;
  }

  const acceptedInvitation = await Invitation.findOneAndUpdate(
    {
      _id: invitation._id,
      acceptedAt: { $exists: false },
      expiresAt: { $gt: now },
    },
    { $set: { acceptedAt: now } },
    { new: true },
  );

  if (!acceptedInvitation) {
    await User.deleteOne({ _id: user._id });
    return NextResponse.json(
      { message: "Invitation is invalid, expired, or already used" },
      { status: 400 },
    );
  }

  await AgentActivity.create({
    agentId: user._id,
    actorId: user._id,
    actorName: user.name,
    action: "account_created",
    newValue: "Agent account created",
  });
  await clearAuthAttempt(request, "invitation-accept", tokenHash);

  return NextResponse.json(
    {
      message: "Account created",
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
    { status: 201 },
  );
}
