import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import {
  findAccessibleCustomer,
  isDuplicateKeyError,
} from "@/lib/customers/access";
import { notifyCustomerAssigned } from "@/lib/notifications/service";
import { updateCustomerSchema } from "@/lib/customers/validation";
import Customer from "@/models/Customer";
import User from "@/models/User";

type RouteContext = { params: Promise<{ customerId: string }> };

function customerResponse(customer: NonNullable<
  Awaited<ReturnType<typeof findAccessibleCustomer>>["customer"]
>) {
  return {
    id: customer._id.toString(),
    fullName: customer.fullName,
    email: customer.email ?? "",
    primaryPhone: customer.primaryPhone,
    alternatePhone: customer.alternatePhone ?? "",
    company: customer.company ?? "",
    address: customer.address ?? "",
    status: customer.status,
    assignedAgent: customer.assignedAgent
      ? {
          id: customer.assignedAgent._id.toString(),
          name: customer.assignedAgent.name,
          email: customer.assignedAgent.email,
          isActive: customer.assignedAgent.isActive,
        }
      : null,
    createdBy: customer.createdBy?.toString() ?? null,
    creationSource: customer.creationSource,
    isArchived: customer.isArchived,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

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

  return NextResponse.json({ customer: customerResponse(result.customer) });
}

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
  const customer = result.customer;
  if (!customer) {
    return NextResponse.json(
      { message: "Customer not found" },
      { status: 404 },
    );
  }
  if (customer.isArchived) {
    return NextResponse.json(
      { message: "Restore this customer before editing" },
      { status: 409 },
    );
  }
  const previousAssignedAgentId = customer.assignedAgent
    ? customer.assignedAgent._id.toString()
    : "";

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid JSON body" },
      { status: 400 },
    );
  }
  const parsed = updateCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Invalid customer details" },
      { status: 400 },
    );
  }
  if (
    user.role === "agent" &&
    Object.hasOwn(parsed.data, "assignedAgentId")
  ) {
    return NextResponse.json(
      { message: "Agents cannot assign or reassign customers" },
      { status: 403 },
    );
  }

  const nextPrimaryPhone =
    parsed.data.primaryPhone ?? customer.primaryPhone;
  const nextAlternatePhone =
    Object.hasOwn(parsed.data, "alternatePhone")
      ? parsed.data.alternatePhone
      : customer.alternatePhone;
  if (nextAlternatePhone && nextAlternatePhone === nextPrimaryPhone) {
    return NextResponse.json(
      { message: "Alternate phone must differ from the primary phone" },
      { status: 400 },
    );
  }

  if (
    parsed.data.primaryPhone &&
    parsed.data.primaryPhone !== customer.primaryPhone &&
    (await Customer.exists({
      _id: { $ne: customer._id },
      primaryPhone: parsed.data.primaryPhone,
      isArchived: false,
    }))
  ) {
    return NextResponse.json(
      { message: "An active customer already uses this primary phone number" },
      { status: 409 },
    );
  }

  if (
    user.role === "supervisor" &&
    Object.hasOwn(parsed.data, "assignedAgentId")
  ) {
    const assignedAgentId = parsed.data.assignedAgentId;
    if (assignedAgentId === null) {
      customer.assignedAgent = undefined;
    } else if (assignedAgentId) {
      if (!/^[a-f\d]{24}$/i.test(assignedAgentId)) {
        return NextResponse.json(
          { message: "Invalid assigned agent ID" },
          { status: 400 },
        );
      }
      const currentAgentId = customer.assignedAgent
        ? customer.assignedAgent._id.toString()
        : "";
      if (assignedAgentId === currentAgentId) {
        customer.assignedAgent = assignedAgentId;
      } else {
        const agent = await User.findOne({
          _id: assignedAgentId,
          role: "agent",
          isActive: true,
        }).select("_id");
        if (!agent) {
          return NextResponse.json(
            { message: "Select an active agent" },
            { status: 400 },
          );
        }
        customer.assignedAgent = agent._id;
      }
    }
  }

  for (const field of [
    "fullName",
    "email",
    "primaryPhone",
    "alternatePhone",
    "company",
    "address",
    "status",
  ] as const) {
    if (Object.hasOwn(parsed.data, field)) {
      customer.set(field, parsed.data[field] || undefined);
    }
  }

  try {
    await Customer.init();
    await customer.save();
    const refreshed = await Customer.findById(customer._id).populate(
      "assignedAgent",
      "name email isActive availabilityStatus",
    );
    if (!refreshed) {
      return NextResponse.json(
        { message: "Customer not found" },
        { status: 404 },
      );
    }
    const assignedAgentId = refreshed.assignedAgent
      ? refreshed.assignedAgent._id.toString()
      : "";
    if (
      user.role === "supervisor" &&
      assignedAgentId &&
      assignedAgentId !== previousAssignedAgentId
    ) {
      await notifyCustomerAssigned(
        assignedAgentId,
        refreshed._id,
        refreshed.fullName || "A customer",
        `customer-assignment:${refreshed._id}:${assignedAgentId}:${refreshed.updatedAt?.getTime() ?? Date.now()}`,
      );
    }
    return NextResponse.json({
      message: "Customer updated",
      customer: customerResponse(refreshed),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { message: "An active customer already uses this primary phone number" },
        { status: 409 },
      );
    }
    throw error;
  }
}
