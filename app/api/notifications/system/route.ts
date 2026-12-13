import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { notifyUsers } from "@/lib/notifications/service";
import User from "@/models/User";

function isInternalDashboardPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return false;
  }
  const url = new URL(value, "https://nexus-callbridge.invalid");
  return (
    url.origin === "https://nexus-callbridge.invalid" &&
    (url.pathname === "/dashboard" ||
      url.pathname.startsWith("/dashboard/"))
  );
}

const systemAlertSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    message: z.string().trim().min(1).max(1000),
    audience: z.enum(["all", "agents", "supervisors"]),
    href: z
      .string()
      .trim()
      .max(500)
      .refine(isInternalDashboardPath, {
        message: "The destination must be an internal application path",
      })
      .optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }
  if (user.role !== "supervisor") {
    return NextResponse.json(
      { message: "Supervisor access required" },
      { status: 403 },
    );
  }
  await connectToDatabase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid JSON body" },
      { status: 400 },
    );
  }
  const parsed = systemAlertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Invalid system alert" },
      { status: 400 },
    );
  }

  const recipients = await User.find({
    isActive: true,
    ...(parsed.data.audience === "all"
      ? {}
      : { role: parsed.data.audience === "agents" ? "agent" : "supervisor" }),
  })
    .select("_id")
    .lean();
  if (!recipients.length) {
    return NextResponse.json(
      { message: "There are no active users in the selected audience" },
      { status: 409 },
    );
  }

  await notifyUsers(
    recipients.map((recipient) => recipient._id),
    {
      type: "system_alert",
      title: parsed.data.title,
      message: parsed.data.message,
      href: parsed.data.href,
      createdBy: user._id,
    },
  );
  return NextResponse.json(
    { message: "System alert sent", recipientCount: recipients.length },
    { status: 201 },
  );
}
