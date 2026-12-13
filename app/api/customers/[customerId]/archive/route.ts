import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { findAccessibleCustomer } from "@/lib/customers/access";

type RouteContext = { params: Promise<{ customerId: string }> };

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

  const { customerId } = await context.params;
  const result = await findAccessibleCustomer(customerId, user);
  if (result.error === "invalid-id") {
    return NextResponse.json(
      { message: "Invalid customer ID" },
      { status: 400 },
    );
  }
  if (!result.customer) {
    return NextResponse.json(
      { message: "Customer not found" },
      { status: 404 },
    );
  }
  if (result.customer.isArchived) {
    return NextResponse.json({ message: "Customer is already archived" });
  }

  result.customer.isArchived = true;
  await result.customer.save();
  return NextResponse.json({ message: "Customer archived" });
}

export async function POST(request: NextRequest, context: RouteContext) {
  return PATCH(request, context);
}
