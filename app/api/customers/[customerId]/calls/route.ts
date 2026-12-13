import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { findAccessibleCustomer } from "@/lib/customers/access";
import { paginationQuerySchema } from "@/lib/customers/validation";
import { serializeCalls } from "@/lib/calls/serialize";
import Call from "@/models/Call";

type RouteContext = { params: Promise<{ customerId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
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

  const { customerId } = await context.params;
  const accessible = await findAccessibleCustomer(customerId, user);
  if (accessible.error === "invalid-id") {
    return NextResponse.json(
      { message: "Invalid customer ID" },
      { status: 400 },
    );
  }
  if (!accessible.customer) {
    return NextResponse.json(
      { message: "Customer not found" },
      { status: 404 },
    );
  }

  const parsed = paginationQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Invalid call history pagination" },
      { status: 400 },
    );
  }
  const { page: requestedPage, limit } = parsed.data;
  const filter = {
    customerId: accessible.customer._id,
    source: { $ne: "simulation" },
  };
  const totalCount = await Call.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(requestedPage, totalPages);
  const calls = await Call.find(filter)
    .sort({ startedAt: -1, createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return NextResponse.json({
    calls: await serializeCalls(calls, user),
    pagination: { page, limit, totalCount, totalPages },
  });
}
