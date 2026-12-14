import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import { activeCallStatuses } from "@/lib/calls/constants";
import { serializeCalls } from "@/lib/calls/serialize";
import { getEffectiveAgentAvailabilityStatus } from "@/lib/realtime/availability";
import { isAgentOnline } from "@/lib/realtime/availability";
import AgentActivity from "@/models/AgentActivity";
import Call from "@/models/Call";
import User from "@/models/User";
import type { Types } from "mongoose";

interface AgentCallMetrics {
  _id: Types.ObjectId;
  calls: number;
  completedCalls: number;
  missedCalls: number;
  durationSeconds: number;
}

export async function GET(request: NextRequest) {
  if (!process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Authentication is not configured" },
      { status: 500 },
    );
  }
  const supervisor = await getAuthenticatedUser(request);
  if (!supervisor) {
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
  await connectToDatabase();

  const now = new Date();
  const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [
    activeCallCount,
    activeCalls,
    missedCallsLast24Hours,
    missedCallsThisWeek,
    callsLast24Hours,
    missedCalls,
    recentCalls,
    performanceRows,
    agents,
    activities,
  ] = await Promise.all([
    Call.countDocuments({
      source: { $ne: "simulation" },
      status: { $in: activeCallStatuses },
    }),
    Call.find({
      source: { $ne: "simulation" },
      status: { $in: activeCallStatuses },
    })
      .sort({ startedAt: 1, createdAt: 1, _id: 1 })
      .limit(10),
    Call.countDocuments({
      source: { $ne: "simulation" },
      status: "Missed",
      startedAt: { $gte: last24Hours },
    }),
    Call.countDocuments({
      source: { $ne: "simulation" },
      status: "Missed",
      startedAt: { $gte: weekStart },
    }),
    Call.countDocuments({
      source: { $ne: "simulation" },
      startedAt: { $gte: last24Hours },
    }),
    Call.find({ source: { $ne: "simulation" }, status: "Missed" })
      .sort({ missedAt: -1, startedAt: -1, createdAt: -1 })
      .limit(8),
    Call.find({ source: { $ne: "simulation" } })
      .sort({ startedAt: -1, createdAt: -1, _id: -1 })
      .limit(8),
    Call.aggregate<AgentCallMetrics>([
      {
        $match: {
          source: { $ne: "simulation" },
          startedAt: { $gte: weekStart },
          agentId: { $ne: null },
        },
      },
      {
        $group: {
          _id: "$agentId",
          calls: { $sum: 1 },
          completedCalls: {
            $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] },
          },
          missedCalls: {
            $sum: { $cond: [{ $eq: ["$status", "Missed"] }, 1, 0] },
          },
          durationSeconds: {
            $sum: {
              $cond: [
                { $eq: ["$status", "Completed"] },
                "$durationSeconds",
                0,
              ],
            },
          },
        },
      },
    ]),
    User.find({ role: "agent" })
      .select(
        "name email isActive availabilityStatus availabilityUpdatedAt realtimeLastSeenAt activeCallId createdAt",
      )
      .sort({ isActive: -1, name: 1, _id: 1 })
      .lean(),
    AgentActivity.find()
      .select("agentId actorName action previousValue newValue createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(12)
      .lean(),
  ]);

  const uniqueCalls = new Map(
    [...activeCalls, ...missedCalls, ...recentCalls].map((call) => [
      call._id.toString(),
      call,
    ]),
  );
  const serializedCalls = await serializeCalls(
    [...uniqueCalls.values()],
    supervisor,
  );
  const callsById = new Map(serializedCalls.map((call) => [call.id, call]));
  const metricsByAgentId = new Map(
    performanceRows.map((row) => [row._id.toString(), row]),
  );
  const monitoredAgents = agents.map((agent) => {
    const online = agent.isActive && isAgentOnline(agent.realtimeLastSeenAt);
    const status = agent.isActive
      ? getEffectiveAgentAvailabilityStatus(agent.availabilityStatus, online)
      : "Offline";
    const metrics = metricsByAgentId.get(agent._id.toString());
    return {
      id: agent._id.toString(),
      name: agent.name,
      email: agent.email,
      isActive: agent.isActive,
      availabilityStatus: status,
      availabilityUpdatedAt:
        agent.availabilityUpdatedAt ?? agent.updatedAt ?? agent.createdAt,
      activeCallId: agent.activeCallId?.toString() ?? null,
      calls: metrics?.calls ?? 0,
      completedCalls: metrics?.completedCalls ?? 0,
      missedCalls: metrics?.missedCalls ?? 0,
      durationSeconds: metrics?.durationSeconds ?? 0,
    };
  });
  const totals = performanceRows.reduce(
    (result, row) => ({
      calls: result.calls + row.calls,
      completedCalls: result.completedCalls + row.completedCalls,
    }),
    { calls: 0, completedCalls: 0 },
  );
  const activeAgents = monitoredAgents.filter((agent) => agent.isActive);
  const agentNameById = new Map(
    agents.map((agent) => [agent._id.toString(), agent.name]),
  );

  return NextResponse.json(
    {
      generatedAt: now.toISOString(),
      periodStart: weekStart.toISOString(),
      summary: {
        activeCalls: activeCallCount,
        totalAgents: activeAgents.length,
        onlineAgents: activeAgents.filter(
          (agent) => agent.availabilityStatus !== "Offline",
        ).length,
        availableAgents: activeAgents.filter(
          (agent) => agent.availabilityStatus === "Available",
        ).length,
        onCallAgents: activeAgents.filter(
          (agent) => agent.availabilityStatus === "On Call",
        ).length,
        busyAgents: activeAgents.filter(
          (agent) => agent.availabilityStatus === "Busy",
        ).length,
        breakAgents: activeAgents.filter(
          (agent) => agent.availabilityStatus === "Break",
        ).length,
        offlineAgents: activeAgents.filter(
          (agent) => agent.availabilityStatus === "Offline",
        ).length,
        callsLast24Hours,
        missedCallsLast24Hours,
        missedCallsThisWeek,
        callsThisWeek: totals.calls,
        completedCallsThisWeek: totals.completedCalls,
        completionRateThisWeek: totals.calls
          ? Math.round((totals.completedCalls / totals.calls) * 100)
          : 0,
      },
      agents: monitoredAgents.slice(0, 12),
      activeCalls: activeCalls
        .map((call) => callsById.get(call._id.toString()))
        .filter((call) => call !== undefined),
      missedCalls: missedCalls
        .map((call) => callsById.get(call._id.toString()))
        .filter((call) => call !== undefined),
      recentCalls: recentCalls
        .map((call) => callsById.get(call._id.toString()))
        .filter((call) => call !== undefined),
      activities: activities.map((activity) => ({
        id: activity._id.toString(),
        agentId: activity.agentId.toString(),
        agentName: agentNameById.get(activity.agentId.toString()) ?? "Former agent",
        actorName: activity.actorName,
        action: activity.action,
        previousValue: activity.previousValue ?? "",
        newValue: activity.newValue ?? "",
        createdAt: activity.createdAt,
      })),
    },
    { headers: { "Cache-Control": "no-store, private" } },
  );
}
