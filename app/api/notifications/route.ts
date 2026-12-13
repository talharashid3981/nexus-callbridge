import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import Notification from "@/models/Notification";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unread: z.enum(["true", "false"]).default("false"),
});

export async function GET(request: NextRequest) {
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
  await connectToDatabase();

  const parsed = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Invalid notification filters" },
      { status: 400 },
    );
  }

  await Notification.updateMany(
    {
      recipientEmail: user.email,
      userId: { $exists: false },
    },
    {
      $set: { userId: user._id },
      $unset: { recipientEmail: 1 },
    },
  );

  const filter = {
    userId: user._id,
    ...(parsed.data.unread === "true" ? { readAt: { $exists: false } } : {}),
  };
  const [unreadCount, totalCount] = await Promise.all([
    Notification.countDocuments({
      userId: user._id,
      readAt: { $exists: false },
    }),
    Notification.countDocuments(filter),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / parsed.data.limit));
  const page = Math.min(parsed.data.page, totalPages);
  const notifications = await Notification.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * parsed.data.limit)
    .limit(parsed.data.limit)
    .lean();

  return NextResponse.json({
    notifications: notifications.map((notification) => ({
      id: notification._id.toString(),
      type: notification.type,
      title: notification.title,
      message: notification.message,
      href: notification.href ?? null,
      readAt: notification.readAt?.toISOString() ?? null,
      createdAt: notification.createdAt?.toISOString() ?? null,
    })),
    unreadCount,
    pagination: {
      page,
      limit: parsed.data.limit,
      totalCount,
      totalPages,
    },
  });
}
