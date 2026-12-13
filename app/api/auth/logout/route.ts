import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { activeCallStatuses } from "@/lib/calls/constants";
import { notifyAgentOffline } from "@/lib/notifications/service";
import {
  isAgentOnline,
  publishAgentState,
} from "@/lib/realtime/server";
import AgentActivity from "@/models/AgentActivity";
import Call from "@/models/Call";
import User from "@/models/User";

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (user?.role === "agent") {
      const now = new Date();
      const previousStatus = user.availabilityStatus ?? "Offline";
      const wasOnline = isAgentOnline(user.realtimeLastSeenAt);
      const activeCall = user.activeCallId
        ? await Call.findOne({
            _id: user.activeCallId,
            agentId: user._id,
            source: { $ne: "simulation" },
            status: { $in: activeCallStatuses },
          }).select("_id source answeredAt")
        : null;
      const agent = activeCall
        ? await User.findOneAndUpdate(
            { _id: user._id, role: "agent", isActive: true },
            {
              $set: {
                availabilityStatus: "On Call",
                ...(previousStatus === "On Call"
                  ? {}
                  : { availabilityUpdatedAt: now }),
              },
              $unset: { realtimeLastSeenAt: 1, voiceDeviceRegisteredAt: 1 },
            },
            { new: true },
          )
        : await User.findOneAndUpdate(
            { _id: user._id, role: "agent", isActive: true },
            {
              $set: {
                availabilityStatus: "Offline",
                availabilityUpdatedAt: now,
              },
              $unset: {
                activeCallId: 1,
                realtimeLastSeenAt: 1,
                voiceDeviceRegisteredAt: 1,
              },
            },
            { new: true },
          );
      if (agent) {
        const status = agent.availabilityStatus ?? "Offline";
        if (previousStatus !== status) {
          await AgentActivity.create({
            agentId: agent._id,
            actorId: agent._id,
            actorName: agent.name,
            action: "availability_changed",
            previousValue: previousStatus,
            newValue: status,
          });
        }
        publishAgentState(
          agent._id.toString(),
          status,
          false,
          agent.availabilityUpdatedAt ?? now,
        );
        if (wasOnline && previousStatus !== "Offline") {
          await notifyAgentOffline(agent._id, agent.name, now);
        }
      }
    }
  } catch (error) {
    console.error("Could not synchronize agent presence during sign out", error);
  }

  const response = NextResponse.json({ message: "Logged out" });

  response.cookies.set("cb_session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}
