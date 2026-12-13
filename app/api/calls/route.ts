import mongoose, { type QueryFilter } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { publishCallState } from "@/lib/realtime/server";
import { findAccessibleCustomer } from "@/lib/customers/access";
import { manualCallSchema, callListQuerySchema } from "@/lib/calls/validation";
import { getCallOutcomeFromStatus } from "@/lib/calls/constants";
import { serializeCalls } from "@/lib/calls/serialize";
import { notifyCallLifecycle } from "@/lib/notifications/service";
import Call, { type CallRecord } from "@/models/Call";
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

  const parsed = callListQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid call filters" }, { status: 400 });
  }
  const {
    search,
    direction,
    status,
    agentId,
    customerId,
    dateFrom,
    dateTo,
    page: requestedPage,
    limit,
  } = parsed.data;

  if (user.role === "agent" && agentId && agentId !== user._id.toString()) {
    return NextResponse.json(
      { message: "Agents can only view their own handled calls" },
      { status: 403 },
    );
  }
  if (user.role === "supervisor" && agentId && agentId !== "unassigned") {
    if (!mongoose.isValidObjectId(agentId)) {
      return NextResponse.json({ message: "Invalid agent ID" }, { status: 400 });
    }
  }

  const clauses: QueryFilter<CallRecord>[] = [
    { $expr: { $ne: ["$source", "simulation"] } },
  ];
  let accessibleCustomerIds: mongoose.Types.ObjectId[] = [];
  if (user.role === "agent") {
    const [assignedCustomerIds, handledCustomerIds] = await Promise.all([
      Customer.distinct("_id", { assignedAgent: user._id }),
      Call.distinct("customerId", {
        agentId: user._id,
        $expr: { $ne: ["$source", "simulation"] },
      }),
    ]);
    accessibleCustomerIds = [
      ...new Map(
        [...assignedCustomerIds, ...handledCustomerIds].map((id) => [
          id.toString(),
          id,
        ]),
      ).values(),
    ];
    clauses.push({
      $or: [
        { agentId: user._id },
        { customerId: { $in: accessibleCustomerIds } },
      ],
    });
  }
  if (direction) clauses.push({ direction });
  if (status) clauses.push({ status });
  if (agentId === "unassigned") {
    clauses.push({ agentId: null });
  } else if (agentId && user.role === "agent") {
    clauses.push({ agentId: user._id });
  } else if (agentId && user.role === "supervisor") {
    clauses.push({ agentId });
  }
  if (customerId) {
    if (!mongoose.isValidObjectId(customerId)) {
      return NextResponse.json(
        { message: "Invalid customer ID" },
        { status: 400 },
      );
    }
    const accessible = await findAccessibleCustomer(customerId, user);
    if (!accessible.customer) {
      return NextResponse.json({ message: "Customer not found" }, { status: 404 });
    }
    clauses.push({ customerId });
  }
  if (dateFrom || dateTo) {
    const startedAt: Record<string, Date> = {};
    if (dateFrom) startedAt.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
    if (dateTo) {
      startedAt.$lt = new Date(
        new Date(`${dateTo}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000,
      );
    }
    clauses.push({ startedAt });
  }
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escapedSearch, "i");
    const matchingCustomers = await Customer.find({
      ...(user.role === "agent"
        ? { _id: { $in: accessibleCustomerIds } }
        : {}),
      $or: [
        { fullName: pattern },
        { email: pattern },
        { primaryPhone: pattern },
        { alternatePhone: pattern },
      ],
    })
      .select("_id")
      .lean();
    clauses.push({
      $or: [
        { callerNumber: pattern },
        { receiverNumber: pattern },
        { notes: pattern },
        { callRegarding: pattern },
        { customerFeedback: pattern },
        { disposition: pattern },
        { callOutcome: pattern },
        {
          customerId: {
            $in: matchingCustomers.map((customer) => customer._id),
          },
        },
      ],
    });
  }

  const filters = clauses.length ? { $and: clauses } : {};
  const totalCount = await Call.countDocuments(filters);
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(requestedPage, totalPages);
  const calls = await Call.find(filters)
    .sort({ startedAt: -1, createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return NextResponse.json({
    calls: await serializeCalls(calls, user),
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
  const parsed = manualCallSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Invalid call details" },
      { status: 400 },
    );
  }
  if (user.role === "agent" && parsed.data.agentId) {
    return NextResponse.json(
      { message: "Agents cannot log calls for another agent" },
      { status: 403 },
    );
  }

  const accessible = await findAccessibleCustomer(parsed.data.customerId, user);
  if (accessible.error === "invalid-id") {
    return NextResponse.json({ message: "Invalid customer ID" }, { status: 400 });
  }
  const customer = accessible.customer;
  if (!customer) {
    return NextResponse.json({ message: "Customer not found" }, { status: 404 });
  }
  if (customer.isArchived) {
    return NextResponse.json(
      { message: "Restore this customer before logging a call" },
      { status: 409 },
    );
  }
  if (
    parsed.data.customerPhoneKind === "alternate" &&
    !customer.alternatePhone
  ) {
    return NextResponse.json(
      { message: "This customer does not have an alternate phone number" },
      { status: 400 },
    );
  }

  let agentObjectId: mongoose.Types.ObjectId | undefined;
  if (user.role === "agent") {
    agentObjectId = user._id;
  } else if (parsed.data.agentId) {
    const agent = await User.findOne({
      _id: parsed.data.agentId,
      role: "agent",
      isActive: true,
    }).select("_id");
    if (!agent) {
      return NextResponse.json(
        { message: "Select an active agent" },
        { status: 400 },
      );
    }
    agentObjectId = agent._id;
  }

  const startedAt = new Date(parsed.data.startedAt);
  const durationSeconds =
    parsed.data.status === "Completed" ? parsed.data.durationSeconds : 0;
  const endedAt = new Date(startedAt.getTime() + durationSeconds * 1000);
  const customerPhone =
    parsed.data.customerPhoneKind === "alternate"
      ? customer.alternatePhone!
      : customer.primaryPhone;
  const callerNumber =
    parsed.data.direction === "Incoming"
      ? customerPhone
      : parsed.data.otherPartyNumber;
  const receiverNumber =
    parsed.data.direction === "Incoming"
      ? parsed.data.otherPartyNumber
      : customerPhone;
  const call = await Call.create({
    customerId: customer._id,
    agentId: agentObjectId,
    createdBy: user._id,
    direction: parsed.data.direction,
    callerNumber,
    receiverNumber,
    status: parsed.data.status,
    durationSeconds,
    startedAt,
    answeredAt: parsed.data.status === "Completed" ? startedAt : undefined,
    endedAt,
    missedAt: parsed.data.status === "Missed" ? startedAt : undefined,
    rejectedAt: parsed.data.status === "Rejected" ? startedAt : undefined,
    failureReason: parsed.data.failureReason,
    callRegarding: parsed.data.callRegarding,
    notes: parsed.data.notes,
    callOutcome:
      parsed.data.callOutcome ??
      getCallOutcomeFromStatus(parsed.data.status),
    ...(parsed.data.disposition
      ? { disposition: parsed.data.disposition }
      : {}),
    followUpRequired: parsed.data.followUpRequired,
    ...(parsed.data.followUpAt
      ? { followUpAt: new Date(parsed.data.followUpAt) }
      : {}),
    customerFeedback: parsed.data.customerFeedback,
    source: "manual",
  });

  publishCallState({
    callId: call._id.toString(),
    customerId: call.customerId?.toString() ?? null,
    agentId: call.agentId?.toString() ?? null,
    direction: call.direction,
    status: call.status,
  });
  await notifyCallLifecycle(call);

  return NextResponse.json(
    {
      message: "Call logged",
      call: (await serializeCalls([call], user))[0],
    },
    { status: 201 },
  );
}
