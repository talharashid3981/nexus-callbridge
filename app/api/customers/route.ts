import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { isDuplicateKeyError } from "@/lib/customers/access";
import {
  createCustomerSchema,
  customerListQuerySchema,
} from "@/lib/customers/validation";
import { notifyCustomerAssigned } from "@/lib/notifications/service";
import Customer from "@/models/Customer";
import User from "@/models/User";

export async function GET(request: NextRequest) {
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

  const parsed = customerListQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid customer filters" }, { status: 400 });
  }

  const {
    search,
    status,
    archive,
    assignedAgentId,
    page: requestedPage,
    limit,
  } = parsed.data;
  if (assignedAgentId && user.role !== "supervisor") {
    return NextResponse.json({ message: "Supervisor access required" }, { status: 403 });
  }

  const filters: Record<string, unknown> = {
    ...(archive === "all" ? {} : { isArchived: archive === "archived" }),
    ...(status ? { status } : {}),
  };
  if (user.role === "agent") {
    filters.assignedAgent = user._id;
  } else if (assignedAgentId === "unassigned") {
    filters.assignedAgent = null;
  } else if (assignedAgentId) {
    if (!/^[a-f\d]{24}$/i.test(assignedAgentId)) {
      return NextResponse.json({ message: "Invalid assigned agent ID" }, { status: 400 });
    }
    filters.assignedAgent = assignedAgentId;
  }
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escapedSearch, "i");
    filters.$or = [
      { fullName: pattern },
      { primaryPhone: pattern },
      { alternatePhone: pattern },
      { email: pattern },
      { company: pattern },
    ];
  }

  const totalCount = await Customer.countDocuments(filters);
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(requestedPage, totalPages);
  const customers = await Customer.find(filters)
    .select("fullName email primaryPhone alternatePhone company status assignedAgent createdBy creationSource isArchived createdAt updatedAt")
    .populate("assignedAgent", "name email")
    .sort({ updatedAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return NextResponse.json({
    customers: customers.map((customer) => ({
      id: customer._id.toString(),
      fullName: customer.fullName,
      email: customer.email ?? "",
      primaryPhone: customer.primaryPhone,
      alternatePhone: customer.alternatePhone ?? "",
      company: customer.company ?? "",
      status: customer.status,
      assignedAgent: customer.assignedAgent
        ? {
            id: customer.assignedAgent._id.toString(),
            name: customer.assignedAgent.name,
            email: customer.assignedAgent.email,
          }
        : null,
      creationSource: customer.creationSource,
      isArchived: customer.isArchived,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    })),
    pagination: { page, limit, totalCount, totalPages },
  });
}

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
  await connectToDatabase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Invalid customer details" },
      { status: 400 },
    );
  }

  if (
    parsed.data.alternatePhone &&
    parsed.data.alternatePhone === parsed.data.primaryPhone
  ) {
    return NextResponse.json({ message: "Alternate phone must differ from the primary phone" }, { status: 400 });
  }

  let assignedAgentId: string | undefined;
  if (user.role === "agent") {
    if (parsed.data.assignedAgentId) {
      return NextResponse.json({ message: "Agents cannot assign customers" }, { status: 403 });
    }
    assignedAgentId = user._id.toString();
  } else if (parsed.data.assignedAgentId) {
    if (!/^[a-f\d]{24}$/i.test(parsed.data.assignedAgentId)) {
      return NextResponse.json({ message: "Invalid assigned agent ID" }, { status: 400 });
    }
    const agent = await User.findOne({
      _id: parsed.data.assignedAgentId,
      role: "agent",
      isActive: true,
    }).select("_id");
    if (!agent) {
      return NextResponse.json({ message: "Select an active agent" }, { status: 400 });
    }
    assignedAgentId = agent._id.toString();
  }

  try {
    await Customer.init();
    const customer = await Customer.create({
      ...parsed.data,
      email: parsed.data.email?.toLowerCase(),
      assignedAgent: assignedAgentId ?? null,
      createdBy: user._id,
      creationSource: "manual",
    });
    if (user.role === "supervisor" && assignedAgentId) {
      await notifyCustomerAssigned(
        assignedAgentId,
        customer._id,
        customer.fullName || "A customer",
        `customer-assignment:${customer._id}:${assignedAgentId}:${customer.createdAt?.getTime() ?? Date.now()}`,
      );
    }
    return NextResponse.json(
      {
        message: "Customer created",
        customer: {
          id: customer._id.toString(),
          fullName: customer.fullName,
          primaryPhone: customer.primaryPhone,
          assignedAgentId: customer.assignedAgent?.toString() ?? null,
        },
      },
      { status: 201 },
    );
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
