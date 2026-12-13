import type { Types } from "mongoose";
import AgentActivity from "@/models/AgentActivity";
import User from "@/models/User";
import {
  isAgentOnline,
  publishAgentState,
  REALTIME_ONLINE_WINDOW_MS,
} from "@/lib/realtime/server";

export async function reserveAgentForCall(
  callId: Types.ObjectId,
  preferredAgentId?: Types.ObjectId,
  allowFallback = true,
) {
  const reserve = (agentId?: Types.ObjectId) =>
    User.findOneAndUpdate(
      {
        role: "agent",
        isActive: true,
        availabilityStatus: "Available",
        realtimeLastSeenAt: {
          $gte: new Date(Date.now() - REALTIME_ONLINE_WINDOW_MS),
        },
        voiceDeviceRegisteredAt: { $gte: new Date(Date.now() - 3 * 60 * 1000) },
        activeCallId: null,
        ...(agentId ? { _id: agentId } : {}),
      },
      {
        $set: {
          availabilityStatus: "On Call",
          availabilityUpdatedAt: new Date(),
          activeCallId: callId,
        },
      },
      { new: true, sort: { availabilityUpdatedAt: 1, _id: 1 } },
    );

  let agent = preferredAgentId ? await reserve(preferredAgentId) : null;
  if (!agent && allowFallback) {
    agent = await reserve();
  }
  if (!agent) return null;

  try {
    await AgentActivity.create({
      agentId: agent._id,
      actorId: agent._id,
      actorName: agent.name,
      action: "availability_changed",
      previousValue: "Available",
      newValue: "On Call",
    });
  } catch (error) {
    console.error("Could not record the agent availability change", error);
  }
  publishAgentState(
    agent._id.toString(),
    "On Call",
    isAgentOnline(agent.realtimeLastSeenAt),
    agent.availabilityUpdatedAt ?? new Date(),
  );
  return agent;
}

export async function releaseAgentAfterCall(
  callId: Types.ObjectId,
  agentId?: Types.ObjectId,
) {
  if (!agentId) return;
  const now = new Date();
  const presence = await User.findById(agentId).select("realtimeLastSeenAt");
  const isOnline = isAgentOnline(presence?.realtimeLastSeenAt);
  const agent = await User.findOneAndUpdate(
    { _id: agentId, activeCallId: callId, isActive: true },
    isOnline
      ? {
          $set: {
            availabilityStatus: "Available",
            availabilityUpdatedAt: now,
          },
          $unset: { activeCallId: 1 },
        }
      : {
          $set: {
            availabilityStatus: "Offline",
            availabilityUpdatedAt: now,
          },
          $unset: { activeCallId: 1, realtimeLastSeenAt: 1 },
        },
    { new: true },
  );
  if (!agent) return;

  const nextStatus = agent.availabilityStatus ?? "Offline";
  if (nextStatus !== "On Call") {
    try {
      await AgentActivity.create({
        agentId: agent._id,
        actorId: agent._id,
        actorName: agent.name,
        action: "availability_changed",
        previousValue: "On Call",
        newValue: nextStatus,
      });
    } catch (error) {
      console.error("Could not record the agent availability change", error);
    }
  }
  publishAgentState(
    agent._id.toString(),
    nextStatus,
    isOnline,
    agent.availabilityUpdatedAt ?? now,
  );
}
