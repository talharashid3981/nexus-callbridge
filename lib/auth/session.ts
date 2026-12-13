import { verify } from "jsonwebtoken";
import type { HydratedDocument } from "mongoose";
import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import type { UserRecord } from "@/models/User";
import User from "@/models/User";

export type AuthenticatedUser = HydratedDocument<UserRecord>;

export async function getAuthenticatedUserFromToken(
  token: string | undefined,
): Promise<AuthenticatedUser | null> {
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) {
    return null;
  }

  let userId: string;
  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      return null;
    }
    userId = payload.sub;
  } catch {
    return null;
  }

  await connectToDatabase();
  const user = await User.findById(userId);
  return user?.isActive ? user : null;
}

export async function getAuthenticatedUser(
  request: NextRequest,
): Promise<AuthenticatedUser | null> {
  return getAuthenticatedUserFromToken(
    request.cookies.get("cb_session")?.value,
  );
}
