import bcrypt from "bcryptjs";
import { sign } from "jsonwebtoken";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import AgentActivity from "@/models/AgentActivity";
import User from "@/models/User";

const loginSchema = z.object({
  email: z.email().transform((email) => email.trim().toLowerCase()),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "Email or password is invalid" },
      { status: 400 },
    );
  }

  const secret = process.env.JWT_SECRET;

  if (!secret) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  await connectToDatabase();

  const user = await User.findOne({ email: parsed.data.email }).select(
    "+passwordHash",
  );

  if (!user || !user.isActive) {
    return NextResponse.json(
      { message: "Invalid email or password" },
      { status: 401 },
    );
  }

  const passwordMatches = await bcrypt.compare(
    parsed.data.password,
    user.passwordHash,
  );

  if (!passwordMatches) {
    return NextResponse.json(
      { message: "Invalid email or password" },
      { status: 401 },
    );
  }

  if (user.role === "agent" && !user.activeCallId) {
    const previousStatus = user.availabilityStatus ?? "Offline";
    user.availabilityStatus = "Available";
    user.availabilityUpdatedAt = new Date();
    user.realtimeLastSeenAt = undefined;
    user.voiceDeviceRegisteredAt = undefined;
    await user.save();
    if (previousStatus !== "Available") {
      try {
        await AgentActivity.create({
          agentId: user._id,
          actorId: user._id,
          actorName: user.name,
          action: "availability_changed",
          previousValue: previousStatus,
          newValue: "Available",
        });
      } catch (error) {
        console.error("Could not record availability reset during agent login", error);
      }
    }
  }

  const maxAge = parsed.data.rememberMe ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
  const sessionToken = sign({}, secret, {
    subject: user._id.toString(),
    issuer: "nexus-callbridge",
    audience: "nexus-callbridge",
    expiresIn: parsed.data.rememberMe ? "30d" : "8h",
  });

  const response = NextResponse.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });

  response.cookies.set("cb_session", sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });

  return response;
}
