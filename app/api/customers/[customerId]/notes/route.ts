import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { findAccessibleCustomer } from "@/lib/customers/access";
import {
  createCustomerNoteSchema,
  paginationQuerySchema,
} from "@/lib/customers/validation";
import CustomerNote from "@/models/CustomerNote";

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
      { message: "Invalid notes pagination" },
      { status: 400 },
    );
  }
  const { page: requestedPage, limit } = parsed.data;
  const filter = { customerId: accessible.customer._id };
  const totalCount = await CustomerNote.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(requestedPage, totalPages);
  const notes = await CustomerNote.find(filter)
    .select("authorName body createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return NextResponse.json({
    notes: notes.map((note) => ({
      id: note._id.toString(),
      authorName: note.authorName,
      body: note.body,
      createdAt: note.createdAt,
    })),
    pagination: { page, limit, totalCount, totalPages },
  });
}

export async function POST(request: NextRequest, context: RouteContext) {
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
  if (accessible.customer.isArchived) {
    return NextResponse.json(
      { message: "Restore this customer before adding a note" },
      { status: 409 },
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
  const parsed = createCustomerNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "A note between 1 and 5000 characters is required" },
      { status: 400 },
    );
  }

  const note = await CustomerNote.create({
    customerId: accessible.customer._id,
    createdBy: user._id,
    authorName: user.name,
    body: parsed.data.body,
  });
  return NextResponse.json(
    {
      message: "Interaction note added",
      note: {
        id: note._id.toString(),
        authorName: note.authorName,
        body: note.body,
        createdAt: note.createdAt,
      },
    },
    { status: 201 },
  );
}
