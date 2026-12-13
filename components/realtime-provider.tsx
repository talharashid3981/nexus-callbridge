"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { io, type Socket } from "socket.io-client";
import { toast } from "@/lib/toast";
import type {
  ClientToServerEvents,
  RealtimeNotification,
  ServerToClientEvents,
} from "@/lib/realtime/contracts";

type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface RealtimeContextValue {
  socket: RealtimeSocket | null;
  isConnected: boolean;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

export function useRealtime() {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error("useRealtime must be used within RealtimeProvider");
  }
  return context;
}

export default function RealtimeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const [socket, setSocket] = useState<RealtimeSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);
  const seenNotificationIds = useRef(new Set<string>());
  const realtimeIssueNotified = useRef(false);

  async function openNotification(notification: RealtimeNotification) {
    try {
      const response = await fetch(
        `/api/notifications/${encodeURIComponent(notification.id)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ isRead: true }),
        },
      );
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Notification could not be updated.");
      }
      window.dispatchEvent(new Event("nexus:notifications-changed"));
      setNotifications((current) =>
        current.filter((item) => item.id !== notification.id),
      );
      if (notification.href) router.push(notification.href);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Notification could not be updated.";
      toast.error(message);
    }
  }

  useEffect(() => {
    const connection = io({
      autoConnect: false,
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5_000,
      timeout: 10_000,
    });
    let intentionalDisconnect = false;

    function onConnect() {
      setSocket(connection);
      setIsConnected(true);
      if (realtimeIssueNotified.current) {
        toast.success("Live updates have reconnected.");
        realtimeIssueNotified.current = false;
      }
      window.dispatchEvent(new Event("nexus:realtime-connected"));
    }
    function onDisconnect() {
      if (intentionalDisconnect) return;
      setIsConnected(false);
      if (!realtimeIssueNotified.current) {
        toast.warning("Live updates disconnected. Reconnecting…");
        realtimeIssueNotified.current = true;
      }
    }
    function onConnectError() {
      setSocket(connection);
      if (!realtimeIssueNotified.current) {
        toast.warning("Live updates are unavailable. Reconnecting…");
        realtimeIssueNotified.current = true;
      }
    }
    function onNotification(notification: RealtimeNotification) {
      if (seenNotificationIds.current.has(notification.id)) return;
      seenNotificationIds.current.add(notification.id);
      if (seenNotificationIds.current.size > 200) {
        const oldestId = seenNotificationIds.current.values().next().value;
        if (oldestId) seenNotificationIds.current.delete(oldestId);
      }
      setNotifications((current) => [...current, notification].slice(-3));
    }

    connection.on("connect", onConnect);
    connection.on("disconnect", onDisconnect);
    connection.on("connect_error", onConnectError);
    connection.on("notification", onNotification);
    connection.connect();

    function onSignOut() {
      intentionalDisconnect = true;
      connection.disconnect();
      setIsConnected(false);
    }
    window.addEventListener("nexus:voice-signout", onSignOut);

    return () => {
      intentionalDisconnect = true;
      window.removeEventListener("nexus:voice-signout", onSignOut);
      connection.off("connect", onConnect);
      connection.off("disconnect", onDisconnect);
      connection.off("connect_error", onConnectError);
      connection.off("notification", onNotification);
      connection.disconnect();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let heartbeat: number | undefined;
    let presenceErrorNotified = false;

    async function synchronizeAgentPresence() {
      try {
        const response = await fetch("/api/users/me/presence", {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result: {
          message?: string;
          user?: {
            availabilityStatus: string;
            isOnline: boolean;
          };
        } = await response.json();
        if (!response.ok || !result.user) {
          throw new Error(result.message || "Agent presence could not be updated.");
        }
        if (!active) return;
        presenceErrorNotified = false;
        window.dispatchEvent(
          new CustomEvent("nexus:agent-availability", {
            detail: {
              status: result.user.availabilityStatus,
              isOnline: result.user.isOnline,
            },
          }),
        );
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        console.error("Could not synchronize agent presence", error);
        if (!presenceErrorNotified) {
          toast.error("Your online status could not be synchronized.");
          presenceErrorNotified = true;
        }
        window.dispatchEvent(
          new CustomEvent("nexus:agent-availability", {
            detail: { status: "Offline", isOnline: false },
          }),
        );
      }
    }

    async function startAgentHeartbeat() {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const result: { user?: { role: string } } = await response.json();
        if (!active || result.user?.role !== "agent") return;

        await synchronizeAgentPresence();
        heartbeat = window.setInterval(
          () => void synchronizeAgentPresence(),
          20_000,
        );
        function onVisibilityChange() {
          if (document.visibilityState === "visible") {
            void synchronizeAgentPresence();
          }
        }
        document.addEventListener("visibilitychange", onVisibilityChange);
        controller.signal.addEventListener(
          "abort",
          () => document.removeEventListener("visibilitychange", onVisibilityChange),
          { once: true },
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Could not start agent presence heartbeat", error);
          if (!presenceErrorNotified) {
            toast.error("Your online status could not be synchronized.");
            presenceErrorNotified = true;
          }
        }
      }
    }

    void startAgentHeartbeat();
    return () => {
      active = false;
      controller.abort();
      if (heartbeat !== undefined) window.clearInterval(heartbeat);
    };
  }, []);

  const contextValue = useMemo(
    () => ({ socket, isConnected }),
    [isConnected, socket],
  );

  return (
    <RealtimeContext.Provider value={contextValue}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 top-16 z-[70] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {notifications.map((notification) => (
          <div
            className="rounded-xl border border-border bg-surface p-3 shadow-[0_8px_24px_rgba(7,21,15,0.12)]"
            key={notification.id}
          >
            <p className="text-sm font-semibold text-ink">
              {notification.title}
            </p>
            <p className="mt-1 text-xs text-muted">
              {notification.message}
            </p>
            <div className="mt-2 flex items-center justify-between gap-3">
              {notification.href ? (
                <button
                  className="text-xs font-semibold text-ink underline underline-offset-4"
                  onClick={() => void openNotification(notification)}
                  type="button"
                >
                  Open
                </button>
              ) : (
                <span />
              )}
              <button
                className="text-xs text-muted hover:text-ink"
                onClick={() =>
                  setNotifications((current) =>
                    current.filter((item) => item.id !== notification.id),
                  )
                }
                type="button"
              >
                Dismiss
              </button>
            </div>
          </div>
        ))}
      </div>
    </RealtimeContext.Provider>
  );
}
