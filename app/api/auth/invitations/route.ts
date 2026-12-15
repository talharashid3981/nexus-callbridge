import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { createNotification } from "@/lib/notifications/service";
import { getAppBaseUrl } from "@/lib/security/app-url";
import {
  clearAuthAttempt,
  consumeAuthAttempt,
} from "@/lib/security/rate-limit";
import Invitation from "@/models/Invitation";
import Notification from "@/models/Notification";
import User from "@/models/User";

const invitationSchema = z.object({
  email: z.email().transform((email) => email.trim().toLowerCase()),
});

export async function POST(request: NextRequest) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  const supervisor = await getAuthenticatedUser(request);
  if (!supervisor) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  if (supervisor.role !== "supervisor") {
    return NextResponse.json({ message: "Supervisor access required" }, { status: 403 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = invitationSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "A valid email is required" }, { status: 400 });
  }

  const rateLimit = await consumeAuthAttempt(
    request,
    "invitation-create",
    `${supervisor._id.toString()}:${parsed.data.email}`,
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

  if (
    !process.env.BREVO_API_KEY ||
    !process.env.BREVO_SENDER_EMAIL ||
    !process.env.APP_URL
  ) {
    return NextResponse.json(
      { message: "Invitation email is not configured" },
      { status: 500 },
    );
  }

  const appBaseUrl = getAppBaseUrl();
  if (!appBaseUrl) {
    return NextResponse.json(
      { message: "Invitation email is not configured correctly" },
      { status: 500 },
    );
  }

  if (await User.exists({ email: parsed.data.email })) {
    return NextResponse.json(
      { message: "An account already exists for this email" },
      { status: 409 },
    );
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

  await Invitation.deleteMany({
    email: parsed.data.email,
    acceptedAt: { $exists: false },
  });
  await Notification.deleteMany({
    recipientEmail: parsed.data.email,
    type: "agent_invitation",
  });

  const invitation = await Invitation.create({
    email: parsed.data.email,
    tokenHash,
    invitedBy: supervisor._id,
    expiresAt,
  });
  const invitationNotificationKey = `agent-invitation:${invitation._id}`;
  try {
    await createNotification({
      recipientEmail: parsed.data.email,
      type: "agent_invitation",
      title: "New invitation received",
      message: "You have been invited to join Nexus CallBridge as an agent.",
      href: "/dashboard",
      dedupeKey: invitationNotificationKey,
      createdBy: supervisor._id,
    });
  } catch (error) {
    await Invitation.deleteOne({ _id: invitation._id });
    throw error;
  }

  const invitationUrl = new URL("/accept-invitation", appBaseUrl);
  invitationUrl.searchParams.set("token", token);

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
        to: [{ email: parsed.data.email }],
        subject: "Your Nexus CallBridge invitation",
        htmlContent: `<p>You have been invited to Nexus CallBridge as an agent.</p><p><a href="${invitationUrl.toString()}">Accept invitation</a></p><p>This link expires in 72 hours and can only be used once.</p>`,
      }),
    });

    if (!emailResponse.ok) {
      await Invitation.deleteOne({ _id: invitation._id });
      await Notification.deleteOne({ dedupeKey: invitationNotificationKey });
      console.error("Brevo invitation delivery failed", {
        status: emailResponse.status,
      });
      return NextResponse.json(
        { message: "Could not deliver the invitation email" },
        { status: 502 },
      );
    }
  } catch (error) {
    await Invitation.deleteOne({ _id: invitation._id });
    await Notification.deleteOne({ dedupeKey: invitationNotificationKey });
    console.error("Brevo invitation delivery failed", error);
    return NextResponse.json(
      { message: "Could not deliver the invitation email" },
      { status: 502 },
    );
  }

  await clearAuthAttempt(
    request,
    "invitation-create",
    `${supervisor._id.toString()}:${parsed.data.email}`,
  );
  return NextResponse.json(
    { message: "Invitation sent" },
    { status: 201 },
  );
}
