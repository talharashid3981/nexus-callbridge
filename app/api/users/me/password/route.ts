import bcrypt from "bcryptjs";
import { verify } from "jsonwebtoken";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import User from "@/models/User";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export async function POST(request: NextRequest) {
  const token = request.cookies.get("cb_session")?.value;
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  if (!token) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  let userId: string;

  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });

    if (typeof payload === "string" || typeof payload.sub !== "string") {
      throw new Error("Invalid session subject");
    }

    userId = payload.sub;
  } catch {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "Current or new password is invalid" },
      { status: 400 },
    );
  }

  await connectToDatabase();
  const user = await User.findById(userId).select("+passwordHash");

  if (!user || !user.isActive) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  const passwordMatches = await bcrypt.compare(
    parsed.data.currentPassword,
    user.passwordHash,
  );

  if (!passwordMatches) {
    return NextResponse.json(
      { message: "Current password is incorrect" },
      { status: 400 },
    );
  }

  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await user.save();

  const response = NextResponse.json({
    message: "Password changed. Please sign in again.",
  });
  response.cookies.delete("cb_session");
  return response;
}
