import { type QueryFilter, type Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/connect";
import type { CallRecord } from "@/models/Call";
import Call from "@/models/Call";
import User from "@/models/User";

type AnalyticsInterval = "daily" | "weekly" | "monthly";
type DateTruncUnit = "day" | "week" | "month";

interface AnalyticsSummary {
  totalCalls: number;
  incomingCalls: number;
  outgoingCalls: number;
  answeredCalls: number;
  missedCalls: number;
  totalTalkTimeSeconds: number;
  averageCallDurationSeconds: number;
}

interface AnalyticsAggregateResult {
  summary: (AnalyticsSummary & { _id: null })[];
  trends: (AnalyticsSummary & { _id: Date })[];
  agents: (AnalyticsSummary & { _id: Types.ObjectId })[];
}

const emptySummary: AnalyticsSummary = {
  totalCalls: 0,
  incomingCalls: 0,
  outgoingCalls: 0,
  answeredCalls: 0,
  missedCalls: 0,
  totalTalkTimeSeconds: 0,
  averageCallDurationSeconds: 0,
};

function addInterval(date: Date, unit: DateTruncUnit, amount: number) {
  if (unit === "day") {
    return new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + amount,
      ),
    );
  }
  if (unit === "week") {
    return addInterval(date, "day", amount * 7);
  }
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1),
  );
}

function getCurrentBucket(date: Date, unit: DateTruncUnit) {
  if (unit === "day") {
    return new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
  }
  if (unit === "month") {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  }
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() - daysSinceMonday,
    ),
  );
}

function getReportingPeriod(interval: AnalyticsInterval, now: Date) {
  const unit: DateTruncUnit =
    interval === "daily" ? "day" : interval === "weekly" ? "week" : "month";
  const currentBucket = getCurrentBucket(now, unit);
  const bucketCount = interval === "daily" ? 30 : 12;
  const start = addInterval(currentBucket, unit, -(bucketCount - 1));
  const end = addInterval(currentBucket, unit, 1);
  const buckets: Date[] = [];

  for (let bucket = start; bucket < end; bucket = addInterval(bucket, unit, 1)) {
    buckets.push(bucket);
  }

  return { unit, start, end, buckets };
}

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

  const intervalValue = request.nextUrl.searchParams.get("interval") ?? "daily";
  if (
    intervalValue !== "daily" &&
    intervalValue !== "weekly" &&
    intervalValue !== "monthly"
  ) {
    return NextResponse.json(
      { message: "Interval must be daily, weekly, or monthly" },
      { status: 400 },
    );
  }
  const interval: AnalyticsInterval = intervalValue;
  const period = getReportingPeriod(interval, new Date());
  const dateFilter: QueryFilter<CallRecord> = {
    $and: [
      { $expr: { $ne: ["$source", "simulation"] } },
      {
        $or: [
          { startedAt: { $gte: period.start, $lt: period.end } },
          {
            startedAt: null,
            createdAt: { $gte: period.start, $lt: period.end },
          },
        ],
      },
    ],
  };

  const agentAccessFilter: QueryFilter<CallRecord> | undefined =
    user.role === "agent" ? { agentId: user._id } : undefined;

  const callFilter: QueryFilter<CallRecord> = agentAccessFilter
    ? { $and: [dateFilter, agentAccessFilter] }
    : dateFilter;
  const followUpFilter: QueryFilter<CallRecord> = agentAccessFilter
    ? {
        $and: [
          { $expr: { $ne: ["$source", "simulation"] } },
          agentAccessFilter,
          { followUpRequired: true },
        ],
      }
    : {
        $expr: { $ne: ["$source", "simulation"] },
        followUpRequired: true,
      };
  const unit = period.unit;

  const [aggregateRows, followUpsRequired, allAgents] = await Promise.all([
    Call.aggregate<AnalyticsAggregateResult>([
      { $match: callFilter },
      {
        $addFields: {
          analyticsDate: { $ifNull: ["$startedAt", "$createdAt"] },
          isIncoming: {
            $cond: [{ $eq: ["$direction", "Incoming"] }, 1, 0],
          },
          isOutgoing: {
            $cond: [{ $eq: ["$direction", "Outgoing"] }, 1, 0],
          },
          isAnswered: {
            $cond: [
              { $in: ["$status", ["Answered", "Completed"]] },
              1,
              0,
            ],
          },
          isMissed: {
            $cond: [{ $eq: ["$status", "Missed"] }, 1, 0],
          },
          connectedDurationSeconds: {
            $cond: [
              { $in: ["$status", ["Answered", "Completed"]] },
              { $ifNull: ["$durationSeconds", 0] },
              0,
            ],
          },
          completedDurationSeconds: {
            $cond: [
              { $eq: ["$status", "Completed"] },
              { $ifNull: ["$durationSeconds", 0] },
              null,
            ],
          },
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalCalls: { $sum: 1 },
                incomingCalls: { $sum: "$isIncoming" },
                outgoingCalls: { $sum: "$isOutgoing" },
                answeredCalls: { $sum: "$isAnswered" },
                missedCalls: { $sum: "$isMissed" },
                totalTalkTimeSeconds: { $sum: "$connectedDurationSeconds" },
                averageCallDurationSeconds: {
                  $avg: "$completedDurationSeconds",
                },
              },
            },
          ],
          trends: [
            {
              $group: {
                _id: {
                  $dateTrunc: {
                    date: "$analyticsDate",
                    unit,
                    ...(unit === "week" ? { startOfWeek: "Monday" } : {}),
                  },
                },
                totalCalls: { $sum: 1 },
                incomingCalls: { $sum: "$isIncoming" },
                outgoingCalls: { $sum: "$isOutgoing" },
                answeredCalls: { $sum: "$isAnswered" },
                missedCalls: { $sum: "$isMissed" },
                totalTalkTimeSeconds: { $sum: "$connectedDurationSeconds" },
                averageCallDurationSeconds: {
                  $avg: "$completedDurationSeconds",
                },
              },
            },
            { $sort: { _id: 1 } },
          ],
          agents: [
            { $match: { agentId: { $type: "objectId" } } },
            {
              $group: {
                _id: "$agentId",
                totalCalls: { $sum: 1 },
                incomingCalls: { $sum: "$isIncoming" },
                outgoingCalls: { $sum: "$isOutgoing" },
                answeredCalls: { $sum: "$isAnswered" },
                missedCalls: { $sum: "$isMissed" },
                totalTalkTimeSeconds: { $sum: "$connectedDurationSeconds" },
                averageCallDurationSeconds: {
                  $avg: "$completedDurationSeconds",
                },
              },
            },
          ],
        },
      },
    ]),
    user.role === "agent" ? Call.countDocuments(followUpFilter) : 0,
    user.role === "supervisor"
      ? User.find({ role: "agent" }).select("_id name email isActive").lean()
      : [],
  ]);

  const aggregateResult = aggregateRows[0];
  const summary = aggregateResult?.summary[0] ?? emptySummary;
  const trendByDate = new Map(
    (aggregateResult?.trends ?? []).map((trend) => [
      trend._id.toISOString(),
      {
        totalCalls: trend.totalCalls,
        incomingCalls: trend.incomingCalls,
        outgoingCalls: trend.outgoingCalls,
        answeredCalls: trend.answeredCalls,
        missedCalls: trend.missedCalls,
      },
    ]),
  );
  const trends = period.buckets.map((bucket) => ({
    date: bucket.toISOString(),
    ...(trendByDate.get(bucket.toISOString()) ?? {
      totalCalls: 0,
      incomingCalls: 0,
      outgoingCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
    }),
  }));
  const agentMetrics = new Map(
    (aggregateResult?.agents ?? []).map((row) => [row._id.toString(), row]),
  );
  const agentPerformance = allAgents
    .map((agent) => {
      const metrics = agentMetrics.get(agent._id.toString()) ?? emptySummary;
      return {
        id: agent._id.toString(),
        name: agent.name,
        email: agent.email,
        isActive: agent.isActive,
        totalCalls: metrics.totalCalls,
        incomingCalls: metrics.incomingCalls,
        outgoingCalls: metrics.outgoingCalls,
        answeredCalls: metrics.answeredCalls,
        missedCalls: metrics.missedCalls,
        totalTalkTimeSeconds: metrics.totalTalkTimeSeconds,
        averageCallDurationSeconds:
          metrics.averageCallDurationSeconds ?? 0,
      };
    })
    .sort(
      (first, second) =>
        second.totalCalls - first.totalCalls ||
        first.name.localeCompare(second.name),
    );

  return NextResponse.json(
    {
      role: user.role,
      interval,
      period: {
        start: period.start.toISOString(),
        end: new Date(period.end.getTime() - 1).toISOString(),
        timeZone: "UTC",
      },
      metrics: {
        totalCalls: summary.totalCalls,
        incomingCalls: summary.incomingCalls,
        outgoingCalls: summary.outgoingCalls,
        answeredCalls: summary.answeredCalls,
        missedCalls: summary.missedCalls,
        totalTalkTimeSeconds: summary.totalTalkTimeSeconds,
        averageCallDurationSeconds:
          summary.averageCallDurationSeconds ?? 0,
        ...(user.role === "agent" ? { followUpsRequired } : {}),
      },
      trends,
      ...(user.role === "supervisor" ? { agentPerformance } : {}),
    },
    { headers: { "Cache-Control": "no-store, private" } },
  );
}
