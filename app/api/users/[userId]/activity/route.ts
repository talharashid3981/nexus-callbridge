import { verify } from "jsonwebtoken";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db/connect";
import AgentActivity from "@/models/AgentActivity";
import User from "@/models/User";

const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

type RouteContext = { params: Promise<{ userId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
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

  let supervisorId: string;
  try {
    const payload = verify(token, secret, {
      issuer: "nexus-callbridge",
      audience: "nexus-callbridge",
    });
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      throw new Error("Invalid session subject");
    }
    supervisorId = payload.sub;
  } catch {
    return NextResponse.json(
      { message: "Authentication required" },
      { status: 401 },
    );
  }

  await connectToDatabase();
  const supervisor = await User.findById(supervisorId).select("role isActive");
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

  const { userId } = await context.params;
  if (!mongoose.isValidObjectId(userId)) {
    return NextResponse.json({ message: "Invalid agent ID" }, { status: 400 });
  }

  const agent = await User.findById(userId).select("role");
  if (!agent || agent.role !== "agent") {
    return NextResponse.json({ message: "Agent not found" }, { status: 404 });
  }

  const parsed = activityQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Invalid activity pagination" },
      { status: 400 },
    );
  }

  const totalCount = await AgentActivity.countDocuments({ agentId: userId });
  const totalPages = Math.max(1, Math.ceil(totalCount / parsed.data.limit));
  const page = Math.min(parsed.data.page, totalPages);
  const activity = await AgentActivity.find({ agentId: userId })
    .select("action actorName previousValue newValue createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * parsed.data.limit)
    .limit(parsed.data.limit)
    .lean();

  return NextResponse.json({
    activity,
    pagination: {
      page,
      limit: parsed.data.limit,
      totalCount,
      totalPages,
    },
  });
}
