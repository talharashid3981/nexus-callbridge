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
import { toast } from "@/lib/toast";
import type { RealtimeNotification } from "@/lib/realtime/contracts";
import { PollingRealtimeClient } from "@/lib/realtime/client";

const REALTIME_POLL_INTERVAL_MS = 15_000;

interface RealtimeContextValue {
  updates: PollingRealtimeClient | null;
  isReady: boolean;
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
  const [updates] = useState(() => new PollingRealtimeClient());
  const [isReady, setIsReady] = useState(false);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);
  const seenNotificationIds = useRef(new Set<string>());
  const realtimeIssueNotified = useRef(false);
  const notificationSnapshotLoaded = useRef(false);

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
    const controller = new AbortController();
    let active = true;
    let polling = false;
    let presenceErrorNotified = false;

    function showNotification(notification: RealtimeNotification) {
      if (seenNotificationIds.current.has(notification.id)) return;
      seenNotificationIds.current.add(notification.id);
      if (seenNotificationIds.current.size > 200) {
        const oldestId = seenNotificationIds.current.values().next().value;
        if (oldestId) seenNotificationIds.current.delete(oldestId);
      }
      setNotifications((current) => [...current, notification].slice(-3));
      updates?.notifyNotification(notification);
    }

    async function poll() {
      if (polling || !active) return;
      polling = true;
      try {
        const authResponse = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (authResponse.status === 401) {
          setIsReady(false);
          notificationSnapshotLoaded.current = false;
          seenNotificationIds.current.clear();
          return;
        }
        const authResult: {
          message?: string;
          user?: { id: string; role: string };
        } = await authResponse.json();
        if (!authResponse.ok || !authResult.user) {
          throw new Error(authResult.message || "Your session could not be verified.");
        }
        if (!active) return;
        setIsReady(true);
        updates?.notifyPoll();

        if (authResult.user.role === "agent") {
          const presenceResponse = await fetch("/api/users/me/presence", {
            method: "POST",
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          });
          const presenceResult: {
            message?: string;
            user?: {
              availabilityStatus: string;
              isOnline: boolean;
              availabilityUpdatedAt: string;
            };
          } = await presenceResponse.json();
          if (!presenceResponse.ok || !presenceResult.user) {
            throw new Error(
              presenceResult.message || "Agent presence could not be updated.",
            );
          }
          window.dispatchEvent(
            new CustomEvent("nexus:agent-availability", {
              detail: {
                status: presenceResult.user.availabilityStatus,
                isOnline: presenceResult.user.isOnline,
                availabilityUpdatedAt: presenceResult.user.availabilityUpdatedAt,
              },
            }),
          );
        }

        const notificationResponse = await fetch(
          "/api/notifications?limit=50&page=1",
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        const notificationResult: {
          message?: string;
          notifications?: RealtimeNotification[];
        } = await notificationResponse.json();
        if (!notificationResponse.ok || !notificationResult.notifications) {
          throw new Error(
            notificationResult.message || "Notifications could not be synchronized.",
          );
        }
        if (!active) return;
        const newNotifications = notificationResult.notifications.filter(
          (notification) => !seenNotificationIds.current.has(notification.id),
        );
        if (!notificationSnapshotLoaded.current) {
          notificationResult.notifications.forEach((notification) => {
            seenNotificationIds.current.add(notification.id);
          });
          notificationSnapshotLoaded.current = true;
        } else if (newNotifications.length) {
          for (const notification of newNotifications.reverse()) {
            showNotification(notification);
          }
          window.dispatchEvent(new Event("nexus:notifications-changed"));
        }
        presenceErrorNotified = false;
        realtimeIssueNotified.current = false;
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        console.error("Could not poll workspace updates", error);
        if (!realtimeIssueNotified.current) {
          toast.warning("Workspace updates are temporarily unavailable.");
          realtimeIssueNotified.current = true;
        }
        if (presenceErrorNotified) setIsReady(false);
        presenceErrorNotified = true;
      } finally {
        polling = false;
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") void poll();
    }
    function onSignOut() {
      setIsReady(false);
      notificationSnapshotLoaded.current = false;
      seenNotificationIds.current.clear();
    }

    void poll();
    const interval = window.setInterval(
      () => void poll(),
      REALTIME_POLL_INTERVAL_MS,
    );
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("nexus:voice-signout", onSignOut);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("nexus:voice-signout", onSignOut);
    };
  }, [router, updates]);

  const contextValue = useMemo(
    () => ({ updates, isReady }),
    [isReady, updates],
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
            className="rounded-[16px] border border-border bg-surface p-4 shadow-[0_18px_40px_-18px_rgba(5,54,33,.20)]"
            key={notification.id}
          >
            <p className="font-display text-[16px] font-medium text-ink">
              {notification.title}
            </p>
            <p className="mt-1 text-[13px] leading-[1.5] text-muted">
              {notification.message}
            </p>
            <div className="mt-2 flex items-center justify-between gap-3">
              {notification.href ? (
                <button
                  className="font-sans text-[14px] font-medium text-ink underline underline-offset-4"
                  onClick={() => void openNotification(notification)}
                  type="button"
                >
                  Open
                </button>
              ) : (
                <span />
              )}
              <button
                className="font-sans text-[14px] font-medium text-muted hover:text-ink"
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
