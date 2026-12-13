import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import Notification from "@/models/Notification";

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
  await connectToDatabase();
  const result = await Notification.updateMany(
    { userId: user._id, readAt: { $exists: false } },
    { $set: { readAt: new Date() } },
  );
  return NextResponse.json({ updatedCount: result.modifiedCount });
}
