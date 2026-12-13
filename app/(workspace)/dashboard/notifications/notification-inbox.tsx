"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
} from "lucide-react";
import { useRealtime } from "@/components/realtime-provider";
import { useToastState } from "@/components/use-toast-state";
import type { DashboardUser } from "../dashboard-session-page";
import type { RealtimeNotification } from "@/lib/realtime/contracts";
import {
  formatNotificationTime,
  getNotificationAppearance,
} from "@/lib/notification-presentation";

interface NotificationItem extends RealtimeNotification {
  readAt: string | null;
}

interface NotificationListResponse {
  message?: string;
  notifications?: NotificationItem[];
  unreadCount?: number;
  pagination?: {
    page: number;
    totalPages: number;
    totalCount: number;
  };
}

export default function NotificationInbox({
  user,
}: {
  user: DashboardUser;
}) {
  const router = useRouter();
  const { socket, isConnected } = useRealtime();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [error, setError] = useToastState("error");
  const [, setSuccess] = useToastState("success");
  const [isLoading, setIsLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState<"all" | "agents" | "supervisors">(
    "all",
  );
  const [href, setHref] = useState("");
  const [isSendingAlert, setIsSendingAlert] = useState(false);

  const loadNotifications = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      try {
        const query = new URLSearchParams({
          page: String(page),
          limit: "20",
          unread: String(filter === "unread"),
        });
        const response = await fetch(`/api/notifications?${query}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal,
        });
        const result: NotificationListResponse = await response.json();
        if (!response.ok || !result.notifications || !result.pagination) {
          throw new Error(
            result.message || "Notifications could not be loaded.",
          );
        }
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount ?? 0);
        setTotalPages(result.pagination.totalPages);
        setTotalCount(result.pagination.totalCount);
        setError("");
      } catch (loadError) {
        if (signal?.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Notifications could not be loaded.",
        );
      } finally {
        if (!signal?.aborted) setIsLoading(false);
      }
    },
    [filter, page, setError],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadNotifications(controller.signal));
    return () => controller.abort();
  }, [isConnected, loadNotifications]);

  useEffect(() => {
    if (!socket) return;
    const onNotification = () => void loadNotifications();
    socket.on("notification", onNotification);
    return () => {
      socket.off("notification", onNotification);
    };
  }, [loadNotifications, socket]);

  async function setReadState(
    notification: NotificationItem,
    isRead: boolean,
  ) {
    try {
      const response = await fetch(
        `/api/notifications/${encodeURIComponent(notification.id)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ isRead }),
        },
      );
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Notification could not be updated.");
      }
      window.dispatchEvent(new Event("nexus:notifications-changed"));
      await loadNotifications();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Notification could not be updated.",
      );
    }
  }

  async function openNotification(notification: NotificationItem) {
    if (!notification.readAt) {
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
      } catch (updateError) {
        setError(
          updateError instanceof Error
            ? updateError.message
            : "Notification could not be updated.",
        );
        return;
      }
    }
    if (notification.href) {
      router.push(notification.href);
    } else {
      await loadNotifications();
    }
  }

  async function markAllRead() {
    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
        credentials: "same-origin",
      });
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Notifications could not be updated.");
      }
      window.dispatchEvent(new Event("nexus:notifications-changed"));
      setUnreadCount(0);
      await loadNotifications();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Notifications could not be updated.",
      );
    }
  }

  async function sendSystemAlert(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setIsSendingAlert(true);
    try {
      const response = await fetch("/api/notifications/system", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title,
          message,
          audience,
          ...(href.trim() ? { href: href.trim() } : {}),
        }),
      });
      const result: {
        message?: string;
        recipientCount?: number;
      } = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "The system alert could not be sent.");
      }
      setSuccess(
        `Alert sent to ${result.recipientCount ?? 0} active users.`,
      );
      setTitle("");
      setMessage("");
      setHref("");
      await loadNotifications();
    } catch (sendError) {
      setError(
        sendError instanceof Error
          ? sendError.message
          : "The system alert could not be sent.",
      );
    } finally {
      setIsSendingAlert(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.04em]">Notifications</h1>
          <p className="mt-1 text-sm text-muted">
            {unreadCount} unread notification{unreadCount === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            aria-label="Notification filter"
            className="inline-flex rounded-lg border border-border bg-surface-soft p-1"
            role="group"
          >
            <button
              aria-pressed={filter === "all"}
              className={`min-h-9 rounded-md px-4 text-sm font-medium transition-colors ${
                filter === "all"
                  ? "bg-surface text-ink shadow-[0_1px_3px_rgba(7,21,15,0.12)]"
                  : "text-muted hover:text-ink"
              }`}
              onClick={() => {
                setPage(1);
                setFilter("all");
              }}
              type="button"
            >
              All
            </button>
            <button
              aria-pressed={filter === "unread"}
              className={`min-h-9 rounded-md px-4 text-sm font-medium transition-colors ${
                filter === "unread"
                  ? "bg-surface text-ink shadow-[0_1px_3px_rgba(7,21,15,0.12)]"
                  : "text-muted hover:text-ink"
              }`}
              onClick={() => {
                setPage(1);
                setFilter("unread");
              }}
              type="button"
            >
              Unread
            </button>
          </div>
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-text transition-colors hover:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-50"
            disabled={unreadCount === 0}
            onClick={() => void markAllRead()}
            type="button"
          >
            <CheckCheck aria-hidden="true" className="h-4 w-4" />
            Mark all read
          </button>
        </div>
      </header>

      {user.role === "supervisor" && (
        <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
          <h2 className="text-base font-semibold">Send a system alert</h2>
          <p className="mt-1 text-sm text-muted">
            Share an important update with active workspace users.
          </p>
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={sendSystemAlert}>
            <label className="text-sm font-medium">
              Title
              <input
                className="mt-1.5 min-h-10 w-full rounded-lg border border-border px-3 text-sm"
                maxLength={120}
                onChange={(event) => setTitle(event.target.value)}
                required
                value={title}
              />
            </label>
            <label className="text-sm font-medium">
              Audience
              <select
                className="mt-1.5 min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                onChange={(event) =>
                  setAudience(
                    event.target.value as "all" | "agents" | "supervisors",
                  )
                }
                value={audience}
              >
                <option value="all">All active users</option>
                <option value="agents">Agents</option>
                <option value="supervisors">Supervisors</option>
              </select>
            </label>
            <label className="text-sm font-medium sm:col-span-2">
              Message
              <textarea
                className="mt-1.5 min-h-20 w-full rounded-lg border border-border px-3 py-2 text-sm"
                maxLength={1000}
                onChange={(event) => setMessage(event.target.value)}
                required
                value={message}
              />
            </label>
            <label className="text-sm font-medium sm:col-span-2">
              Optional internal link
              <input
                className="mt-1.5 min-h-10 w-full rounded-lg border border-border px-3 text-sm"
                onChange={(event) => setHref(event.target.value)}
                placeholder="/dashboard"
                value={href}
              />
            </label>
            <div className="sm:col-span-2">
              <button
                className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand-900 px-4 text-sm font-semibold text-surface hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={isSendingAlert}
                type="submit"
              >
                {isSendingAlert ? "Sending..." : "Send alert"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
        {isLoading ? (
          <p className="px-5 py-12 text-center text-sm text-muted">
            Loading notifications…
          </p>
        ) : notifications.length ? (
          <ul className="divide-y divide-border-subtle">
            {notifications.map((notification) => {
              const appearance = getNotificationAppearance(notification.type);
              const Icon = appearance.icon;
              return (
                <li
                  className={`group flex items-start gap-3 px-4 py-4 transition-colors hover:bg-surface-soft sm:gap-4 sm:px-5 ${
                    notification.readAt ? "" : "bg-brand-50/45"
                  }`}
                  key={notification.id}
                >
                  <span
                    className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${appearance.tone}`}
                  >
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <button
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    onClick={() => void openNotification(notification)}
                    type="button"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-sm ${
                            notification.readAt
                              ? "font-medium text-text"
                              : "font-semibold text-ink"
                          }`}
                        >
                          {notification.title}
                        </span>
                        <time
                          className="text-xs text-muted"
                          dateTime={notification.createdAt}
                        >
                          {formatNotificationTime(notification.createdAt)}
                        </time>
                      </span>
                      <span className="mt-1 block text-sm leading-6 text-text-2">
                        {notification.message}
                      </span>
                      {notification.href && (
                        <span className="mt-2 block text-xs font-semibold text-text">
                          Open related item
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    aria-label={
                      notification.readAt ? "Mark as unread" : "Mark as read"
                    }
                    className="grid h-9 w-9 shrink-0 place-items-center self-center rounded-lg border border-border bg-surface text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                    onClick={() =>
                      void setReadState(notification, !notification.readAt)
                    }
                    title={
                      notification.readAt ? "Mark as unread" : "Mark as read"
                    }
                    type="button"
                  >
                    {notification.readAt ? (
                      <Bell aria-hidden="true" className="h-4 w-4" />
                    ) : (
                      <Check aria-hidden="true" className="h-4 w-4" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : error ? null : (
          <p className="px-5 py-12 text-center text-sm text-muted">
            {filter === "unread"
              ? "There are no unread notifications."
              : "No notifications yet."}
          </p>
        )}

        <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-muted">
            Showing {totalCount === 0 ? 0 : (page - 1) * 20 + 1}–
            {Math.min(page * 20, totalCount)} of {totalCount} notifications · 20 per page
          </p>
          <div className="flex gap-2">
            <button
              className="min-h-9 rounded-lg border border-border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              Previous
            </button>
            <button
              className="min-h-9 rounded-lg border border-border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              disabled={page >= totalPages}
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              type="button"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
