import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSessionToken } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import {
  clearAuthAttempt,
  consumeAuthAttempt,
} from "@/lib/security/rate-limit";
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
  const rateLimit = await consumeAuthAttempt(
    request,
    "login",
    parsed.data.email,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: "Too many login attempts. Try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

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
  const expiresAt = new Date(Date.now() + maxAge * 1000);
  const sessionToken = await createSessionToken(
    user._id.toString(),
    expiresAt,
  );
  await clearAuthAttempt(request, "login", parsed.data.email);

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
