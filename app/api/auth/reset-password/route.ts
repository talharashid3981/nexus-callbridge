import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { deleteSessionsForUser } from "@/lib/auth/session";
import {
  clearAuthAttempt,
  consumeAuthAttempt,
} from "@/lib/security/rate-limit";
import { connectToDatabase } from "@/lib/db/connect";
import PasswordResetToken from "@/models/PasswordResetToken";
import User from "@/models/User";

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = resetPasswordSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "Token or password is invalid" },
      { status: 400 },
    );
  }

  const tokenHash = createHash("sha256")
    .update(parsed.data.token)
    .digest("hex");
  const rateLimit = await consumeAuthAttempt(
    request,
    "reset-password",
    tokenHash,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: "Too many password-reset attempts. Try again later." },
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
  const resetToken = await PasswordResetToken.findOne({
    tokenHash,
    usedAt: { $exists: false },
    expiresAt: { $gt: now },
  });

  if (!resetToken) {
    return NextResponse.json(
      { message: "Reset token is invalid, expired, or already used" },
      { status: 400 },
    );
  }

  const user = await User.findOne({
    _id: resetToken.userId,
    isActive: true,
  });

  if (!user) {
    return NextResponse.json(
      { message: "Reset token is invalid, expired, or already used" },
      { status: 400 },
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const consumedToken = await PasswordResetToken.findOneAndUpdate(
    {
      _id: resetToken._id,
      usedAt: { $exists: false },
      expiresAt: { $gt: now },
    },
    { $set: { usedAt: now } },
    { new: true },
  );

  if (!consumedToken) {
    return NextResponse.json(
      { message: "Reset token is invalid, expired, or already used" },
      { status: 400 },
    );
  }

  user.passwordHash = passwordHash;
  await user.save();
  await deleteSessionsForUser(user._id.toString());
  await clearAuthAttempt(request, "reset-password", tokenHash);

  await PasswordResetToken.deleteMany({
    userId: user._id,
    _id: { $ne: consumedToken._id },
  });

  return NextResponse.json({ message: "Password reset successfully" });
}
