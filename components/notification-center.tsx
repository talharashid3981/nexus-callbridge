"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRealtime } from "@/components/realtime-provider";
import type { RealtimeNotification } from "@/lib/realtime/contracts";
import { useToastState } from "@/components/use-toast-state";
import {
  formatNotificationTime,
  getNotificationAppearance,
} from "@/lib/notification-presentation";

interface NotificationItem extends RealtimeNotification {
  readAt: string | null;
}

interface NotificationsResponse {
  message?: string;
  notifications?: NotificationItem[];
  unreadCount?: number;
}

export default function NotificationCenter() {
  const router = useRouter();
  const { updates, isReady } = useRealtime();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [, setError] = useToastState("error");
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/notifications?limit=5&page=1", {
        cache: "no-store",
        credentials: "same-origin",
        signal,
      });
      const result: NotificationsResponse = await response.json();
      if (!response.ok || !result.notifications) {
        throw new Error(result.message || "Notifications could not be loaded.");
      }
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount ?? 0);
      setError("");
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Notifications could not be loaded.",
      );
    }
  }, [setError]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadNotifications(controller.signal));
    return () => controller.abort();
  }, [isReady, loadNotifications]);

  useEffect(() => {
    if (!updates) return;
    function onNotification() {
      void loadNotifications();
    }
    updates.on("notification", onNotification);
    return () => {
      updates.off("notification", onNotification);
    };
  }, [loadNotifications, updates]);

  useEffect(() => {
    function onNotificationsChanged() {
      void loadNotifications();
    }
    window.addEventListener(
      "nexus:notifications-changed",
      onNotificationsChanged,
    );
    return () =>
      window.removeEventListener(
        "nexus:notifications-changed",
        onNotificationsChanged,
      );
  }, [loadNotifications]);

  useEffect(() => {
    if (!isOpen) return;
    function closeOnPointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setIsOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("pointerdown", closeOnPointerDown);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnPointerDown);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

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
      const now = new Date().toISOString();
      setNotifications((current) =>
        current.map((notification) => ({
          ...notification,
          readAt: notification.readAt ?? now,
        })),
      );
      setUnreadCount(0);
      setError("");
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Notifications could not be updated.",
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
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id
              ? { ...item, readAt: new Date().toISOString() }
              : item,
          ),
        );
        setUnreadCount((current) => Math.max(0, current - 1));
      } catch (updateError) {
        setError(
          updateError instanceof Error
            ? updateError.message
            : "Notification could not be updated.",
        );
        return;
      }
    }
    setIsOpen(false);
    if (notification.href) router.push(notification.href);
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          unreadCount
            ? `Notifications, ${unreadCount} unread`
            : "Notifications"
        }
        className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface text-text transition-colors hover:bg-brand-50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <Bell aria-hidden="true" className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-accent-coral px-1 text-xs font-medium text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <section
          aria-label="Recent notifications"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(21rem,calc(100vw-2rem))] overflow-hidden rounded-[16px] border border-border bg-surface shadow-[0_18px_40px_-18px_rgba(5,54,33,.20)]"
          role="dialog"
        >
          <div className="flex min-h-[50px] items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="font-display text-[16px] font-medium text-ink">
                Notifications
              </h2>
              <span className="inline-flex h-6 shrink-0 items-center rounded-[12px] bg-coral-soft px-2.5 text-xs font-medium text-status-missed-text">
                {unreadCount} unread
              </span>
            </div>
            <button
              className="shrink-0 rounded-[10px] px-2 py-1 font-sans text-[14px] font-medium text-text-2 transition-colors hover:bg-brand-50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={unreadCount === 0}
              onClick={() => void markAllRead()}
              type="button"
            >
              Mark all read
            </button>
          </div>

          <div className="max-h-[25rem] overflow-y-auto">
            {notifications.length ? (
              notifications.map((notification) => {
                const appearance = getNotificationAppearance(notification.type);
                const Icon = appearance.icon;
                return (
                  <button
                    className={`flex w-full items-start gap-2 border-b border-border px-3 py-3 text-left transition-colors hover:bg-surface-soft ${
                      notification.readAt ? "" : "bg-brand-50/45"
                    }`}
                    key={notification.id}
                    onClick={() => void openNotification(notification)}
                    type="button"
                  >
                    <span
                      aria-label={notification.readAt ? undefined : "Unread"}
                      className={`mt-[15px] h-1.5 w-1.5 shrink-0 rounded-full ${
                        notification.readAt ? "bg-transparent" : "bg-brand-700"
                      }`}
                    />
                    <span
                      className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[12px] ${appearance.tone}`}
                    >
                      <Icon aria-hidden="true" className="h-[17px] w-[17px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 text-[13px] font-medium leading-5 text-ink">
                          {notification.title}
                        </span>
                        <time
                          className="shrink-0 pt-0.5 text-xs text-muted"
                          dateTime={notification.createdAt}
                        >
                          {formatNotificationTime(notification.createdAt)}
                        </time>
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-[1.5] text-text-2">
                        {notification.message}
                      </span>
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="px-4 py-8 text-center text-[13px] text-muted">
                You’re all caught up.
              </p>
            )}
          </div>

          <Link
            className="block border-t border-border px-4 py-3 text-center font-sans text-[14px] font-medium text-text transition-colors hover:bg-brand-50 hover:text-ink"
            href="/dashboard/notifications"
            onClick={() => setIsOpen(false)}
          >
            View all notifications
          </Link>
        </section>
      )}
    </div>
  );
}
