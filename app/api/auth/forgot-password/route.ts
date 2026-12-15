import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import {
  clearAuthAttempt,
  consumeAuthAttempt,
} from "@/lib/security/rate-limit";
import { getAppBaseUrl } from "@/lib/security/app-url";
import PasswordResetToken from "@/models/PasswordResetToken";
import User from "@/models/User";

const forgotPasswordSchema = z.object({
  email: z.email().transform((email) => email.trim().toLowerCase()),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = forgotPasswordSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "A valid email is required" }, { status: 400 });
  }

  const rateLimit = await consumeAuthAttempt(
    request,
    "forgot-password",
    parsed.data.email,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: "Too many password-reset requests. Try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

  if (
    !process.env.BREVO_API_KEY ||
    !process.env.BREVO_SENDER_EMAIL ||
    !process.env.APP_URL
  ) {
    return NextResponse.json(
      { message: "Password-reset email is not configured" },
      { status: 500 },
    );
  }

  const appBaseUrl = getAppBaseUrl();
  if (!appBaseUrl) {
    return NextResponse.json(
      { message: "Password-reset email is not configured correctly" },
      { status: 500 },
    );
  }

  await connectToDatabase();
  const user = await User.findOne({
    email: parsed.data.email,
    isActive: true,
  });

  if (!user) {
    return NextResponse.json({
      message: "If an active account exists for this email, a reset link will be sent",
    });
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await PasswordResetToken.deleteMany({
    userId: user._id,
    usedAt: { $exists: false },
  });

  const resetToken = await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = new URL("/reset-password", appBaseUrl);
  resetUrl.searchParams.set("token", token);

  try {
    const emailResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          email: process.env.BREVO_SENDER_EMAIL,
          name: process.env.BREVO_SENDER_NAME || "Nexus CallBridge",
        },
        to: [{ email: user.email }],
        subject: "Reset your Nexus CallBridge password",
        htmlContent: `<p>A password reset was requested for your account.</p><p><a href="${resetUrl.toString()}">Reset password</a></p><p>This link expires in 30 minutes and can only be used once.</p>`,
      }),
    });

    if (!emailResponse.ok) {
      await PasswordResetToken.deleteOne({ _id: resetToken._id });
      console.error("Brevo password-reset delivery failed", {
        status: emailResponse.status,
      });
      return NextResponse.json(
        { message: "Could not deliver the password-reset email" },
        { status: 502 },
      );
    }
    await clearAuthAttempt(
      request,
      "forgot-password",
      parsed.data.email,
    );
  } catch (error) {
    await PasswordResetToken.deleteOne({ _id: resetToken._id });
    console.error("Brevo password-reset delivery failed", error);
    return NextResponse.json(
      { message: "Could not deliver the password-reset email" },
      { status: 502 },
    );
  }

  return NextResponse.json({
    message: "If an active account exists for this email, a reset link will be sent",
  });
}
