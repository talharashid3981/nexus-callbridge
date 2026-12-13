import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import Notification from "@/models/Notification";

const updateSchema = z.object({ isRead: z.boolean() }).strict();
type RouteContext = { params: Promise<{ notificationId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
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

  const { notificationId } = await context.params;
  if (!mongoose.isValidObjectId(notificationId)) {
    return NextResponse.json(
      { message: "Invalid notification ID" },
      { status: 400 },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid JSON body" },
      { status: 400 },
    );
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "A read state is required" },
      { status: 400 },
    );
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId: user._id },
    parsed.data.isRead
      ? { $set: { readAt: new Date() } }
      : { $unset: { readAt: 1 } },
    { new: true },
  ).lean();
  if (!notification) {
    return NextResponse.json(
      { message: "Notification not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({
    notification: {
      id: notification._id.toString(),
      readAt: notification.readAt?.toISOString() ?? null,
    },
  });
}
