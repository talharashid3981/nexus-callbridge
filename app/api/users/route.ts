import { verify } from "jsonwebtoken";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import { isAgentOnline } from "@/lib/realtime/availability";
import { getEffectiveAgentAvailabilityStatus } from "@/lib/realtime/availability";
import { agentAvailabilityStatuses } from "@/models/User";
import User from "@/models/User";

const agentListQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  active: z.enum(["all", "active", "inactive"]).optional().default("all"),
  availability: z
    .enum(agentAvailabilityStatuses)
    .optional(),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export async function GET(request: NextRequest) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }

  const token = request.cookies.get("cb_session")?.value;
  if (!token) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }

  let userId: string;
  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      throw new Error("Invalid session subject");
    }
    userId = payload.sub;
  } catch {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }

  await connectToDatabase();
  const supervisor = await User.findById(userId).select("role isActive");
  if (!supervisor?.isActive) {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }
  if (supervisor.role !== "supervisor") {
    return NextResponse.json(
      { message: "Supervisor access required" },
      { status: 403 },
    );
  }

  const parsed = agentListQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Invalid agent list filters" },
      { status: 400 },
    );
  }

  const { search, active, availability, limit } = parsed.data;
  const requestedPage = parsed.data.page;
  const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const searchRegex = new RegExp(escapedSearch, "i");
  const clauses: Array<Record<string, unknown>> = [];
  const onlineCutoff = new Date(Date.now() - 60_000);
  if (availability === "Offline") {
    clauses.push(
      { availabilityStatus: { $ne: "On Call" } },
      {
        $or: [
          { realtimeLastSeenAt: { $lt: onlineCutoff } },
          { realtimeLastSeenAt: null },
        ],
      },
    );
  } else if (availability === "Available") {
    clauses.push(
      { realtimeLastSeenAt: { $gte: onlineCutoff } },
      { availabilityStatus: { $in: ["Available", "Offline", null] } },
    );
  } else if (availability === "Busy" || availability === "Break") {
    clauses.push(
      { availabilityStatus: availability },
      { realtimeLastSeenAt: { $gte: onlineCutoff } },
    );
  } else if (availability) {
    clauses.push({ availabilityStatus: availability });
  }
  if (search) {
    clauses.push({
      $or: [{ name: searchRegex }, { email: searchRegex }],
    });
  }
  const filters = {
    role: "agent" as const,
    ...(active !== "all" ? { isActive: active === "active" } : {}),
    ...(clauses.length > 0 ? { $and: clauses } : {}),
  };

  const totalCount = await User.countDocuments(filters);
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(requestedPage, totalPages);
  const agents = await User.find(filters)
    .select("name email isActive availabilityStatus availabilityUpdatedAt realtimeLastSeenAt createdAt")
    .sort({ createdAt: -1, _id: 1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return NextResponse.json({
    agents: agents.map((agent) => ({
      id: agent._id.toString(),
      name: agent.name,
      email: agent.email,
      isActive: agent.isActive,
      availabilityStatus: getEffectiveAgentAvailabilityStatus(
        agent.availabilityStatus,
        isAgentOnline(agent.realtimeLastSeenAt),
      ),
      availabilityUpdatedAt:
        agent.availabilityUpdatedAt ?? agent.createdAt,
      isOnline: isAgentOnline(agent.realtimeLastSeenAt),
      createdAt: agent.createdAt,
    })),
    pagination: { page, limit, totalCount, totalPages },
  });
}
