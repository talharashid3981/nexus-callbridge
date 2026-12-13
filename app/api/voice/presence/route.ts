import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import User from "@/models/User";

const presenceSchema = z
  .object({ registered: z.boolean() })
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
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }
  if (user.role !== "agent") {
    return NextResponse.json({ message: "Agent access required" }, { status: 403 });
  }
  await connectToDatabase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = presenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid browser phone state" }, { status: 400 });
  }

  const updatedUser = await User.findOneAndUpdate(
    { _id: user._id, role: "agent", isActive: true },
    parsed.data.registered
      ? { $set: { voiceDeviceRegisteredAt: new Date() } }
      : { $unset: { voiceDeviceRegisteredAt: 1 } },
    { new: true },
  );
  if (!updatedUser) {
    return NextResponse.json(
      { message: "The agent account is no longer active" },
      { status: 409 },
    );
  }
  return NextResponse.json({
    registered: parsed.data.registered,
    availabilityStatus: updatedUser.availabilityStatus ?? "Offline",
  });
}
