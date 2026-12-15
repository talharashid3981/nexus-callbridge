import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import RateLimit from "@/models/RateLimit";

export const AUTH_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export function getClientIp(request: NextRequest) {
  const vercelForwardedFor = request.headers.get("x-vercel-forwarded-for");
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const value =
    vercelForwardedFor?.split(",")[0]?.trim() ||
    forwardedFor?.split(",")[0]?.trim() ||
    realIp?.trim();
  return value || "unknown";
}

export function createRateLimitKey(scope: string, identifier: string) {
  return createHash("sha256")
    .update(`${scope}:${identifier}`)
    .digest("hex");
}

export async function consumeAuthAttempt(
  request: NextRequest,
  scope: string,
  identifier: string,
) {
  await connectToDatabase();
  const key = createRateLimitKey(
    scope,
    `${getClientIp(request)}:${identifier}`,
  );
  const now = new Date();
  const blockedUntil = new Date(now.getTime() + AUTH_RATE_LIMIT_WINDOW_MS);

  const existing = await RateLimit.findOne({
    key,
    blockedUntil: { $gt: now },
  })
    .select("blockedUntil")
    .lean();

  if (existing?.blockedUntil) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((existing.blockedUntil.getTime() - now.getTime()) / 1000),
      ),
    };
  }

  try {
    await RateLimit.updateOne(
      { key },
      {
        $set: {
          blockedUntil,
          expiresAt: blockedUntil,
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const concurrent = await RateLimit.findOne({
      key,
      blockedUntil: { $gt: now },
    })
      .select("blockedUntil")
      .lean();
    if (concurrent?.blockedUntil) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil(
            (concurrent.blockedUntil.getTime() - now.getTime()) / 1000,
          ),
        ),
      };
    }
    throw error;
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function clearAuthAttempt(
  request: NextRequest,
  scope: string,
  identifier: string,
) {
  await connectToDatabase();
  const key = createRateLimitKey(
    scope,
    `${getClientIp(request)}:${identifier}`,
  );
  await RateLimit.deleteOne({ key });
}
