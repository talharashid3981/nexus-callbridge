import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteSessionsForUser,
  getAuthenticatedUser,
} from "@/lib/auth/session";
import User from "@/models/User";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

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

  const passwordUser = await User.findById(user._id).select("+passwordHash");
  if (!passwordUser) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }

  const passwordMatches = await bcrypt.compare(
    parsed.data.currentPassword,
    passwordUser.passwordHash,
  );

  if (!passwordMatches) {
    return NextResponse.json(
      { message: "Current password is incorrect" },
      { status: 400 },
    );
  }

  passwordUser.passwordHash = await bcrypt.hash(
    parsed.data.newPassword,
    12,
  );
  await passwordUser.save();
  await deleteSessionsForUser(passwordUser._id.toString());

  const response = NextResponse.json({
    message: "Password changed. Please sign in again.",
  });
  response.cookies.delete("cb_session");
  return response;
}
