import { randomBytes } from "node:crypto";
import { sign, verify } from "jsonwebtoken";
import type { HydratedDocument } from "mongoose";
import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import type { UserRecord } from "@/models/User";
import Session from "@/models/Session";
import User from "@/models/User";

export type AuthenticatedUser = HydratedDocument<UserRecord>;

function getSessionClaims(token: string) {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;

  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });
    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string"
    ) {
      return null;
    }
    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    return null;
  }
}

export async function createSessionToken(
  userId: string,
  expiresAt: Date,
) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Authentication is not configured");

  const sessionId = randomBytes(32).toString("base64url");
  await Session.create({ sessionId, userId, expiresAt });
  const expiresIn = Math.max(
    1,
    Math.floor((expiresAt.getTime() - Date.now()) / 1000),
  );

  return sign({ sid: sessionId }, secret, {
    subject: userId,
    issuer: "nexus-callbridge",
    audience: "nexus-callbridge",
    expiresIn,
  });
}

export async function getAuthenticatedUserFromToken(
  token: string | undefined,
): Promise<AuthenticatedUser | null> {
  if (!token) return null;
  const claims = getSessionClaims(token);
  if (!claims) return null;

  await connectToDatabase();
  const session = await Session.exists({
    sessionId: claims.sessionId,
    userId: claims.userId,
    expiresAt: { $gt: new Date() },
  });
  if (!session) return null;

  const user = await User.findById(claims.userId);
  return user?.isActive ? user : null;
}

export async function deleteSessionForToken(token: string | undefined) {
  if (!token) return;
  const claims = getSessionClaims(token);
  if (!claims) return;
  await connectToDatabase();
  await Session.deleteOne({
    sessionId: claims.sessionId,
    userId: claims.userId,
  });
}

export async function deleteSessionsForUser(userId: string) {
  await connectToDatabase();
  await Session.deleteMany({ userId });
}

export async function getAuthenticatedUser(
  request: NextRequest,
): Promise<AuthenticatedUser | null> {
  return getAuthenticatedUserFromToken(
    request.cookies.get("cb_session")?.value,
  );
}
