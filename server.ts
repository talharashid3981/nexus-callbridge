import { createServer } from "node:http";
import { decode } from "jsonwebtoken";
import next from "next";
import { Server as SocketIOServer } from "socket.io";
import type { Socket } from "socket.io";
import { connectToDatabase } from "./lib/db/connect";
import { getAuthenticatedUserFromToken } from "./lib/auth/session";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "./lib/realtime/contracts";
import {
  publishAgentState,
  setRealtimeServer,
} from "./lib/realtime/server";
import {
  notifyAgentOffline,
  processDueFollowUpNotifications,
} from "./lib/notifications/service";
import type { RealtimeServer } from "./lib/realtime/server";
import AgentActivity from "./models/AgentActivity";
import User, {
  type UserRole,
} from "./models/User";

interface SocketIdentity {
  userId: string;
  name: string;
  role: UserRole;
  expiresAt: number;
}

const dev = process.argv.includes("--dev");
const hostname = process.env.HOST ?? "0.0.0.0";
const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const app = next({ dev, hostname, port });
const userSockets = new Map<string, Set<string>>();
const disconnectTimers = new Map<string, NodeJS.Timeout>();
const sessionExpiryTimers = new Map<string, NodeJS.Timeout>();

function getSessionToken(cookieHeader: string | undefined) {
  for (const pair of cookieHeader?.split(";") ?? []) {
    const separator = pair.indexOf("=");
    if (separator < 0 || pair.slice(0, separator).trim() !== "cb_session") {
      continue;
    }
    try {
      return decodeURIComponent(pair.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

type AuthenticatedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  { identity: SocketIdentity }
>;

function socketIdentity(socket: AuthenticatedSocket) {
  return socket.data.identity;
}

async function setAgentOnline(userId: string) {
  await connectToDatabase();
  const now = new Date();
  let agent = await User.findOneAndUpdate(
    { _id: userId, role: "agent", isActive: true },
    { $set: { realtimeLastSeenAt: now } },
    { new: true },
  );
  if (!agent) return;

  const previousStatus = agent.availabilityStatus ?? "Offline";
  if (previousStatus === "Offline" && !agent.activeCallId) {
    const availableAgent = await User.findOneAndUpdate(
      {
        _id: agent._id,
        role: "agent",
        isActive: true,
        availabilityStatus: "Offline",
        activeCallId: null,
      },
      {
        $set: {
          availabilityStatus: "Available",
          availabilityUpdatedAt: now,
        },
      },
      { new: true },
      
    );
    if (availableAgent) {
      agent = availableAgent;
      try {
        await AgentActivity.create({
          agentId: agent._id,
          actorId: agent._id,
          actorName: agent.name,
          action: "availability_changed",
          previousValue: previousStatus,
          newValue: "Available",
        });
      } catch (error) {
        console.error("Could not record automatic agent availability", error);
      }
    } else {
      agent = (await User.findById(agent._id)) ?? agent;
    }
  }

  publishAgentState(
    agent._id.toString(),
    agent.availabilityStatus ?? "Offline",
    true,
    agent.availabilityUpdatedAt ?? agent.updatedAt ?? now,
  );
}

async function setAgentOffline(userId: string) {
  await connectToDatabase();
  const now = new Date();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const previous = await User.findOne({
      _id: userId,
      role: "agent",
      isActive: true,
    }).select("name availabilityStatus availabilityUpdatedAt realtimeLastSeenAt");
    const offlineAgent = await User.findOneAndUpdate(
      {
        _id: userId,
        role: "agent",
        isActive: true,
        activeCallId: null,
      },
      { $unset: { realtimeLastSeenAt: 1 } },
      { new: true },
    );
    if (offlineAgent) {
      publishAgentState(
        offlineAgent._id.toString(),
        previous?.availabilityStatus ?? offlineAgent.availabilityStatus ?? "Offline",
        false,
        previous?.availabilityUpdatedAt ?? offlineAgent.availabilityUpdatedAt ?? now,
      );
      if (previous?.realtimeLastSeenAt) {
        await notifyAgentOffline(
          offlineAgent._id,
          offlineAgent.name,
          previous.realtimeLastSeenAt,
        );
      }
      return;
    }

    const onCallAgent = await User.findOneAndUpdate(
      {
        _id: userId,
        role: "agent",
        isActive: true,
        activeCallId: { $ne: null },
      },
      { $unset: { realtimeLastSeenAt: 1 } },
      { new: true },
    );
    if (onCallAgent) {
      publishAgentState(
        onCallAgent._id.toString(),
        onCallAgent.availabilityStatus ?? "On Call",
        false,
        onCallAgent.availabilityUpdatedAt ?? now,
      );
      if (previous?.realtimeLastSeenAt) {
        await notifyAgentOffline(
          onCallAgent._id,
          onCallAgent.name,
          previous.realtimeLastSeenAt,
        );
      }
      return;
    }

    const activeAgent = await User.exists({
      _id: userId,
      role: "agent",
      isActive: true,
    });
    if (!activeAgent) return;
  }

  console.error("Could not synchronize agent offline state after socket disconnect", {
    userId,
  });
}

async function startServer() {
  await app.prepare();
  const handle = app.getRequestHandler();
  const httpServer = createServer((request, response) => {
    void handle(request, response);
  });
  const io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    { identity: SocketIdentity }
  >(httpServer, {
    connectionStateRecovery: {
      maxDisconnectionDuration: 120_000,
      skipMiddlewares: false,
    },
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      const host = request.headers.host;
      if (!host) {
        callback("Host is required", false);
        return;
      }
      if (!origin) {
        callback(null, true);
        return;
      }
      try {
        callback(null, new URL(origin).host.toLowerCase() === host.toLowerCase());
      } catch {
        callback("Invalid origin", false);
      }
    },
  });
  const realtimeServer = io as RealtimeServer;
  setRealtimeServer(realtimeServer);

  io.use(async (socket, next) => {
    try {
      const token = getSessionToken(socket.request.headers.cookie);
      const user = await getAuthenticatedUserFromToken(token);
      if (!user) {
        next(new Error("Authentication required"));
        return;
      }
      const payload = token ? decode(token) : null;
      const expiresAt =
        payload && typeof payload === "object" ? payload.exp : undefined;
      if (typeof expiresAt !== "number") {
        next(new Error("Authentication required"));
        return;
      }
      socket.data.identity = {
        userId: user._id.toString(),
        name: user.name,
        role: user.role,
        expiresAt,
      };
      next();
    } catch (error) {
      console.error("Socket.IO authentication failed", error);
      next(new Error("Realtime authentication is temporarily unavailable"));
    }
  });

  io.on("connection", (socket) => {
    const identity = socketIdentity(socket);
    const previousExpiryTimer = sessionExpiryTimers.get(socket.id);
    if (previousExpiryTimer) clearTimeout(previousExpiryTimer);
    const expireSession = () => {
      const remaining = identity.expiresAt * 1000 - Date.now();
      if (remaining <= 0) {
        socket.disconnect(true);
        return;
      }
      const timer = setTimeout(expireSession, Math.min(remaining, 60 * 60 * 1000));
      timer.unref();
      sessionExpiryTimers.set(socket.id, timer);
    };
    expireSession();
    const room = `user:${identity.userId}`;
    socket.join(room);
    if (identity.role === "supervisor") socket.join("supervisors");

    if (identity.role === "agent") {
      const timer = disconnectTimers.get(identity.userId);
      if (timer) {
        clearTimeout(timer);
        disconnectTimers.delete(identity.userId);
      }
      const sockets = userSockets.get(identity.userId) ?? new Set<string>();
      sockets.add(socket.id);
      userSockets.set(identity.userId, sockets);
      void setAgentOnline(identity.userId).catch((error: unknown) => {
        console.error("Could not synchronize agent online state", error);
      });
    }

    socket.on("disconnect", () => {
      const expiryTimer = sessionExpiryTimers.get(socket.id);
      if (expiryTimer) {
        clearTimeout(expiryTimer);
        sessionExpiryTimers.delete(socket.id);
      }
      if (identity.role !== "agent") return;
      const sockets = userSockets.get(identity.userId);
      sockets?.delete(socket.id);
      if (sockets?.size) return;
      userSockets.delete(identity.userId);

      const timer = setTimeout(() => {
        disconnectTimers.delete(identity.userId);
        if (userSockets.has(identity.userId)) return;
        void setAgentOffline(identity.userId).catch((error: unknown) => {
          console.error("Could not synchronize agent offline state", error);
        });
      }, 8_000);
      timer.unref();
      disconnectTimers.set(identity.userId, timer);
    });
  });

  const heartbeat = setInterval(() => {
    const onlineAgentIds = [...userSockets.entries()]
      .filter(([, sockets]) => sockets.size > 0)
      .map(([userId]) => userId);
    if (!onlineAgentIds.length) return;
    void connectToDatabase()
      .then(() =>
        User.updateMany(
          {
            _id: { $in: onlineAgentIds },
            role: "agent",
            isActive: true,
          },
          { $set: { realtimeLastSeenAt: new Date() } },
        ),
      )
      .catch((error: unknown) => {
        console.error("Could not refresh realtime agent presence", error);
      });
  }, 20_000);
  heartbeat.unref();

  let followUpReminderScanRunning = false;
  const runFollowUpReminderScan = () => {
    if (followUpReminderScanRunning) return;
    followUpReminderScanRunning = true;
    void connectToDatabase()
      .then(processDueFollowUpNotifications)
      .catch((error: unknown) => {
        console.error("Could not process due follow-up reminders", error);
      })
      .finally(() => {
        followUpReminderScanRunning = false;
      });
  };
  const followUpReminderInterval = setInterval(
    runFollowUpReminderScan,
    60_000,
  );
  followUpReminderInterval.unref();
  runFollowUpReminderScan();

  httpServer.listen(port, hostname, () => {
    console.info(`> Nexus CallBridge listening on http://${hostname}:${port}`);
  });
}

void startServer().catch((error: unknown) => {
  console.error("Could not start Nexus CallBridge", error);
  process.exitCode = 1;
});
