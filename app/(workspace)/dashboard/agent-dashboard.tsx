"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  AlertCircle,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Eye,
  EyeOff,
  Info,
  Phone,
  PhoneMissed,
  TrendingUp,
} from "lucide-react";
import DashboardShell from "./dashboard-shell";
import { useRealtime } from "@/components/realtime-provider";
import { useToastState } from "@/components/use-toast-state";
import { getEffectiveAgentAvailabilityStatus } from "@/lib/realtime/availability";
import type { NotificationType } from "@/models/Notification";

interface DashboardUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
  availabilityStatus:
    | "Available"
    | "On Call"
    | "Busy"
    | "Break"
    | "Offline";
  availabilityUpdatedAt: string;
}

const allAvailabilityStatuses: DashboardUser["availabilityStatus"][] = [
  "Available",
  "On Call",
  "Busy",
  "Break",
  "Offline",
];
const availabilityOptions = allAvailabilityStatuses.filter(
  (status) => status !== "On Call" && status !== "Offline",
);

function isAvailabilityStatus(
  value: string,
): value is DashboardUser["availabilityStatus"] {
  return allAvailabilityStatuses.some((status) => status === value);
}

interface AgentDashboardProps {
  user: DashboardUser;
}

type DashboardRange = "7D" | "30D" | "12W";
type AnalyticsInterval = "daily" | "weekly";

interface AgentAnalytics {
  interval: AnalyticsInterval;
  period: { start: string; end: string; timeZone: string };
  metrics: {
    totalCalls: number;
    incomingCalls: number;
    outgoingCalls: number;
    answeredCalls: number;
    missedCalls: number;
    totalTalkTimeSeconds: number;
    averageCallDurationSeconds: number;
    followUpsRequired: number;
  };
  trends: {
    date: string;
    totalCalls: number;
    incomingCalls: number;
    outgoingCalls: number;
    answeredCalls: number;
    missedCalls: number;
  }[];
}

interface AgentDashboardCall {
  id: string;
  customer: {
    id: string;
    fullName: string;
    primaryPhone: string;
  } | null;
  direction: "Incoming" | "Outgoing";
  callerNumber: string;
  receiverNumber: string;
  source: "manual" | "provider";
  status: string;
  durationSeconds: number;
  startedAt: string | null;
  answeredAt: string | null;
  callRegarding: string;
  disposition: string | null;
  followUpRequired: boolean;
  followUpAt: string | null;
}

interface AgentDashboardNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string | null;
}

interface AgentDashboardData {
  analytics: AgentAnalytics;
  calls: AgentDashboardCall[];
  notifications: AgentDashboardNotification[];
  unreadCount: number;
}

function formatCallDuration(seconds: number) {
  if (seconds < 1) return "—";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function formatTalkTime(seconds: number) {
  const totalMinutes = Math.floor(Math.max(0, seconds) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function formatDateRange(start: string | undefined, end: string | undefined) {
  if (!start || !end) return "Loading dates";
  const options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  };
  const formatter = new Intl.DateTimeFormat(undefined, options);
  return `${formatter.format(new Date(start))} – ${formatter.format(new Date(end))}`;
}

function formatCallTime(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatRelativeTime(value: string | null) {
  if (!value) return "Recently";
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Recently";
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (elapsedMinutes < 1) return "Just now";
  if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`;
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours} hr ago`;
  return `${Math.floor(elapsedHours / 24)} day ago`;
}

function formatDueStatus(value: string | null) {
  if (!value) return "Time not set";
  const minutes = Math.ceil((new Date(value).getTime() - Date.now()) / 60_000);
  if (minutes > 60) {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `Due in ${hours}h ${remainingMinutes}m`;
  }
  if (minutes > 1) return `Due in ${minutes} min`;
  if (minutes >= 0) return "Due now";
  const overdueMinutes = Math.abs(minutes);
  if (overdueMinutes < 60) return `Overdue by ${overdueMinutes} min`;
  return `Overdue by ${Math.floor(overdueMinutes / 60)}h`;
}

function getCustomerInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function getNotificationIcon(type: NotificationType) {
  switch (type) {
    case "call_completed":
      return CheckCircle2;
    case "missed_call":
      return PhoneMissed;
    case "follow_up":
      return Clock3;
    case "incoming_call":
      return Phone;
    default:
      return type === "system_alert" ? Info : AlertCircle;
  }
}

function buildSmoothPath(points: { x: number; y: number }[]) {
  if (!points.length) return "";
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const midX = (previous.x + point.x) / 2;
    return `${path} Q ${midX} ${previous.y} ${point.x} ${point.y}`;
  }, "");
}

function CallsTrendChart({
  trends,
  range,
}: {
  trends: AgentAnalytics["trends"];
  range: DashboardRange;
}) {
  const visibleTrends =
    range === "7D" ? trends.slice(-7) : trends;
  const maxValue = Math.max(
    2,
    ...visibleTrends.flatMap((trend) => [
      trend.incomingCalls,
      trend.outgoingCalls,
    ]),
  );
  const step = Math.max(1, Math.ceil(maxValue / 4));
  const yMax = step * 4;
  const chartLeft = 76;
  const chartRight = 976;
  const chartTop = 24;
  const chartBottom = 208;
  const pointsFor = (key: "incomingCalls" | "outgoingCalls") =>
    visibleTrends.map((trend, index) => ({
      x:
        visibleTrends.length < 2
          ? (chartLeft + chartRight) / 2
          : chartLeft +
            (index / (visibleTrends.length - 1)) * (chartRight - chartLeft),
      y:
        chartBottom -
        (trend[key] / yMax) * (chartBottom - chartTop),
      value: trend[key],
      date: trend.date,
    }));
  const incomingPoints = pointsFor("incomingCalls");
  const outgoingPoints = pointsFor("outgoingCalls");
  const incomingPath = buildSmoothPath(incomingPoints);
  const outgoingPath = buildSmoothPath(outgoingPoints);
  const incomingArea = incomingPoints.length
    ? `${incomingPath} L ${incomingPoints[incomingPoints.length - 1].x} ${chartBottom} L ${incomingPoints[0].x} ${chartBottom} Z`
    : "";
  const outgoingArea = outgoingPoints.length
    ? `${outgoingPath} L ${outgoingPoints[outgoingPoints.length - 1].x} ${chartBottom} L ${outgoingPoints[0].x} ${chartBottom} Z`
    : "";
  const labelIndexes = new Set(
    visibleTrends.map((_, index) =>
      visibleTrends.length < 8
        ? index
        : Math.round((index * (visibleTrends.length - 1)) / 6),
    ),
  );

  function formatChartDate(value: string) {
    return new Intl.DateTimeFormat(undefined, {
      weekday: range === "7D" ? "short" : undefined,
      month: range === "7D" ? undefined : "short",
      day: range === "7D" ? undefined : "numeric",
      timeZone: "UTC",
    }).format(new Date(value));
  }

  return (
    <div className="mt-4">
      {visibleTrends.length ? (
        <svg
          aria-label={`Incoming and outgoing calls over ${range}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          viewBox="0 0 1000 252"
        >
          {[0, 1, 2, 3, 4].map((tick) => {
            const value = yMax - tick * step;
            const y =
              chartTop +
              (tick / 4) * (chartBottom - chartTop);
            return (
              <g key={tick}>
                <line
                  stroke="var(--color-border)"
                  strokeDasharray="3 5"
                  strokeWidth="1"
                  x1={chartLeft}
                  x2={chartRight}
                  y1={y}
                  y2={y}
                />
                <text
                  fill="var(--color-muted)"
                  fontSize="12"
                  textAnchor="end"
                  x={chartLeft - 16}
                  y={y + 4}
                >
                  {value}
                </text>
              </g>
            );
          })}
          <path
            d={incomingArea}
            fill="var(--color-chart-incoming)"
            fillOpacity="0.15"
          />
          <path
            d={outgoingArea}
            fill="var(--color-chart-outgoing)"
            fillOpacity="0.12"
          />
          <path
            d={incomingPath}
            fill="none"
            stroke="var(--color-chart-incoming)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path
            d={outgoingPath}
            fill="none"
            stroke="var(--color-chart-outgoing)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          {incomingPoints.map((point, index) => (
            <g key={`incoming-${point.date}`}>
              <circle
                cx={point.x}
                cy={point.y}
                fill="var(--color-chart-incoming)"
                r="5"
              />
              {range === "7D" && (
                <text
                  fill="var(--color-text)"
                  fontSize="13"
                  fontWeight="600"
                  textAnchor="middle"
                  x={point.x}
                  y={point.y - 12}
                >
                  {point.value}
                </text>
              )}
              {labelIndexes.has(index) && (
                <text
                  fill="var(--color-muted)"
                  fontSize="11"
                  textAnchor="middle"
                  x={point.x}
                  y={chartBottom + 25}
                >
                  {formatChartDate(point.date)}
                </text>
              )}
            </g>
          ))}
          {outgoingPoints.map((point) => (
            <circle
              cx={point.x}
              cy={point.y}
              fill="var(--color-chart-outgoing)"
              key={`outgoing-${point.date}`}
              r="5"
            />
          ))}
        </svg>
      ) : (
        <p className="grid min-h-48 place-items-center text-sm text-muted">
          No call activity for this period.
        </p>
      )}
    </div>
  );
}

export default function AgentDashboard({ user }: AgentDashboardProps) {
  const { socket } = useRealtime();
  const router = useRouter();
  const pathname = usePathname();
  const isProfilePage = pathname === "/dashboard/profile";
  const [name, setName] = useState(user.name);
  const [, setProfileMessage] = useToastState("success");
  const [, setProfileError] = useToastState("error");
  const [profilePending, setProfilePending] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useToastState("success");
  const [, setPasswordError] = useToastState("error");
  const [passwordPending, setPasswordPending] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [availabilityStatus, setAvailabilityStatus] = useState(
    user.availabilityStatus,
  );
  const [availabilityUpdatedAt, setAvailabilityUpdatedAt] = useState(
    user.availabilityUpdatedAt,
  );
  const [isOnline, setIsOnline] = useState(false);
  const [, setAvailabilityMessage] = useToastState("success");
  const [, setAvailabilityError] = useToastState("error");
  const [availabilityPending, setAvailabilityPending] = useState(false);
  const [openAvailabilityMenuId, setOpenAvailabilityMenuId] = useState<
    string | null
  >(null);
  const [dashboardRange, setDashboardRange] = useState<DashboardRange>("7D");
  const [dashboardData, setDashboardData] =
    useState<AgentDashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardRetry, setDashboardRetry] = useState(0);
  const [callClock, setCallClock] = useState(0);
  const [dashboardError, setDashboardError] = useState("");
  const displayedAvailability = getEffectiveAgentAvailabilityStatus(
    availabilityStatus,
    isOnline,
  );

  useEffect(() => {
    const activeMenuId = openAvailabilityMenuId ?? "";
    if (!activeMenuId) return;

    function closeAvailabilityMenu(event: PointerEvent) {
      if (
        event.target instanceof Element &&
        !event.target.closest("[data-availability-control]")
      ) {
        setOpenAvailabilityMenuId(null);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        document
          .getElementById(activeMenuId)
          ?.querySelector<HTMLButtonElement>("[data-availability-trigger]")
          ?.focus();
        setOpenAvailabilityMenuId(null);
      }
    }

    document.addEventListener("pointerdown", closeAvailabilityMenu);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeAvailabilityMenu);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [openAvailabilityMenuId]);

  useEffect(() => {
    if (!socket) return;
    function onAgentState(event: {
      agentId: string;
      availabilityStatus: DashboardUser["availabilityStatus"];
      isOnline: boolean;
      availabilityUpdatedAt: string;
    }) {
      if (event.agentId !== user.id) return;
      setAvailabilityStatus(event.availabilityStatus);
      setAvailabilityUpdatedAt(event.availabilityUpdatedAt);
      setIsOnline(event.isOnline);
      window.dispatchEvent(
        new CustomEvent("nexus:agent-availability", {
          detail: { status: event.availabilityStatus, isOnline: event.isOnline },
        }),
      );
    }
    socket.on("agent:state", onAgentState);
    return () => {
      socket.off("agent:state", onAgentState);
    };
  }, [socket, user.id]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function refreshPresence() {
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
            availabilityStatus: DashboardUser["availabilityStatus"];
            availabilityUpdatedAt: string;
            isOnline: boolean;
          };
        } = await response.json();
        if (!response.ok || !result.user) {
          throw new Error(result.message || "Could not synchronize your presence.");
        }
        if (!active) return;
        setAvailabilityStatus(result.user.availabilityStatus);
        setAvailabilityUpdatedAt(result.user.availabilityUpdatedAt);
        setIsOnline(result.user.isOnline);
        setAvailabilityError("");
        window.dispatchEvent(
          new CustomEvent("nexus:agent-availability", {
            detail: {
              status: result.user.availabilityStatus,
              isOnline: result.user.isOnline,
            },
          }),
        );
      } catch (presenceError) {
        if (!active || controller.signal.aborted) return;
        setIsOnline(false);
        setAvailabilityError(
          presenceError instanceof Error
            ? presenceError.message
            : "Could not synchronize your presence.",
        );
      }
    }

    void refreshPresence();
    return () => {
      active = false;
      controller.abort();
    };
  }, [setAvailabilityError, user.id]);

  useEffect(() => {
    if (isProfilePage) return;
    const controller = new AbortController();
    let active = true;

    async function loadDashboardData() {
      setDashboardLoading(true);
      setDashboardError("");
      const interval: AnalyticsInterval =
        dashboardRange === "12W" ? "weekly" : "daily";

      try {
        const [analyticsResponse, callsResponse, notificationsResponse] =
          await Promise.all([
            fetch(`/api/analytics?interval=${interval}`, {
              cache: "no-store",
              credentials: "same-origin",
              signal: controller.signal,
            }),
            fetch(
              `/api/calls?agentId=${encodeURIComponent(user.id)}&limit=50&page=1`,
              {
                cache: "no-store",
                credentials: "same-origin",
                signal: controller.signal,
              },
            ),
            fetch("/api/notifications?limit=4&page=1", {
              cache: "no-store",
              credentials: "same-origin",
              signal: controller.signal,
            }),
          ]);

        if (
          analyticsResponse.status === 401 ||
          callsResponse.status === 401 ||
          notificationsResponse.status === 401
        ) {
          router.replace("/login");
          return;
        }

        const [analyticsResult, callsResult, notificationsResult] =
          (await Promise.all([
            analyticsResponse.json(),
            callsResponse.json(),
            notificationsResponse.json(),
          ])) as [
            {
              interval?: AnalyticsInterval;
              period?: AgentAnalytics["period"];
              metrics?: AgentAnalytics["metrics"];
              trends?: AgentAnalytics["trends"];
              message?: string;
            },
            { calls?: AgentDashboardCall[]; message?: string },
            {
              notifications?: AgentDashboardNotification[];
              unreadCount?: number;
              message?: string;
            },
          ];

        if (
          !analyticsResponse.ok ||
          !analyticsResult.metrics ||
          !analyticsResult.trends ||
          !analyticsResult.period
        ) {
          throw new Error(
            analyticsResult.message || "Unable to load call analytics.",
          );
        }
        if (!callsResponse.ok || !callsResult.calls) {
          throw new Error(callsResult.message || "Unable to load recent calls.");
        }
        if (
          !notificationsResponse.ok ||
          !notificationsResult.notifications
        ) {
          throw new Error(
            notificationsResult.message || "Unable to load notifications.",
          );
        }

        if (active) {
          setDashboardData({
            analytics: {
              interval: analyticsResult.interval ?? interval,
              period: analyticsResult.period,
              metrics: analyticsResult.metrics,
              trends: analyticsResult.trends,
            },
            calls: callsResult.calls,
            notifications: notificationsResult.notifications,
            unreadCount: notificationsResult.unreadCount ?? 0,
          });
        }
      } catch (loadError) {
        if (!active || controller.signal.aborted) return;
        setDashboardError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load dashboard data.",
        );
      } finally {
        if (active) setDashboardLoading(false);
      }
    }

    void loadDashboardData();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    dashboardRange,
    dashboardRetry,
    isProfilePage,
    router,
    setDashboardError,
    user.id,
  ]);

  useEffect(() => {
    const refreshCalls = (event?: { agentId?: string | null }) => {
      if (!event?.agentId || event.agentId === user.id) {
        setDashboardRetry((retry) => retry + 1);
      }
    };
    socket?.on("call:updated", refreshCalls);
    socket?.on("connect", refreshCalls);
    return () => {
      socket?.off("call:updated", refreshCalls);
      socket?.off("connect", refreshCalls);
    };
  }, [socket, user.id]);

  const hasAnsweredCall =
    dashboardData?.calls.some(
      (call) => call.status === "Answered" && call.answeredAt,
    ) ?? false;
  useEffect(() => {
    if (!hasAnsweredCall) return;
    const initialTick = window.setTimeout(() => setCallClock(Date.now()), 0);
    const timer = window.setInterval(() => setCallClock(Date.now()), 1000);
    return () => {
      window.clearTimeout(initialTick);
      window.clearInterval(timer);
    };
  }, [hasAnsweredCall]);

  useEffect(() => {
    function onAgentPresence(event: Event) {
      const detail = (event as CustomEvent<{
        status?: string;
        isOnline?: boolean;
      }>).detail;
      if (!detail?.status || !isAvailabilityStatus(detail.status)) return;
      setAvailabilityStatus(detail.status);
      setIsOnline(detail.isOnline ?? detail.status !== "Offline");
    }
    window.addEventListener("nexus:agent-availability", onAgentPresence);
    return () =>
      window.removeEventListener("nexus:agent-availability", onAgentPresence);
  }, []);

  useEffect(() => {
    function onAvailabilityUpdated(event: Event) {
      const detail = (event as CustomEvent<{
        status?: string;
        isOnline?: boolean;
      }>).detail;
      const status = detail?.status;
      if (!status || !isAvailabilityStatus(status)) return;
      setAvailabilityStatus(status);
      setAvailabilityUpdatedAt(new Date().toISOString());
      setIsOnline(detail?.isOnline ?? status !== "Offline");
      setAvailabilityMessage(
        status === "On Call"
          ? "Your availability changed automatically because a call is active."
          : "Your availability returned to Available after the call ended.",
      );
    }
    window.addEventListener("nexus:availability-updated", onAvailabilityUpdated);
    return () =>
      window.removeEventListener(
        "nexus:availability-updated",
        onAvailabilityUpdated,
      );
  }, [setAvailabilityMessage]);

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileMessage("");
    setProfileError("");
    setProfilePending(true);

    try {
      const response = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name }),
      });
      const result: { message?: string; user?: { name: string } } =
        await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not update your profile.");
      }

      setName(result.user.name);
      setProfileMessage("Your profile has been updated.");
    } catch (submitError) {
      setProfileError(
        submitError instanceof Error
          ? submitError.message
          : "Could not update your profile.",
      );
    } finally {
      setProfilePending(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");
    setPasswordPending(true);

    try {
      const response = await fetch("/api/users/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not change your password.");
      }

      setPasswordMessage(result.message || "Password changed. Sign in again.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (submitError) {
      setPasswordError(
        submitError instanceof Error
          ? submitError.message
          : "Could not change your password.",
      );
    } finally {
      setPasswordPending(false);
    }
  }

  async function updateAvailability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOpenAvailabilityMenuId(null);
    setAvailabilityMessage("");
    setAvailabilityError("");
    setAvailabilityPending(true);

    try {
      const response = await fetch("/api/users/me/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ availabilityStatus }),
      });
      const result: {
        message?: string;
        user?: {
          availabilityStatus: DashboardUser["availabilityStatus"];
          availabilityUpdatedAt: string;
          isOnline: boolean;
        };
      } = await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not update your availability.");
      }

      setAvailabilityStatus(result.user.availabilityStatus);
      setAvailabilityUpdatedAt(result.user.availabilityUpdatedAt);
      setIsOnline(result.user.isOnline);
      window.dispatchEvent(
        new CustomEvent("nexus:agent-availability", {
          detail: {
            status: result.user.availabilityStatus,
            isOnline: result.user.isOnline,
          },
        }),
      );
      setAvailabilityMessage("Your availability has been updated.");
    } catch (submitError) {
      setAvailabilityError(
        submitError instanceof Error
          ? submitError.message
          : "Could not update your availability.",
      );
    } finally {
      setAvailabilityPending(false);
    }
  }

  async function logout() {
    setLogoutPending(true);
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        throw new Error("Could not sign out. Please try again.");
      }
      router.replace("/login");
      router.refresh();
    } catch (logoutError) {
      setProfileError(
        logoutError instanceof Error
          ? logoutError.message
          : "Could not sign out.",
      );
    } finally {
      setLogoutPending(false);
    }
  }

  const dashboardMetrics = dashboardData?.analytics.metrics;
  const recentCalls = dashboardData?.calls.slice(0, 3) ?? [];
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  const followUpCalls = (dashboardData?.calls ?? [])
    .filter((call) => {
      if (!call.followUpRequired || !call.followUpAt) return false;
      const followUpTime = new Date(call.followUpAt).getTime();
      return (
        followUpTime >= todayStart.getTime() &&
        followUpTime < tomorrowStart.getTime()
      );
    })
    .sort((first, second) => {
      if (!first.followUpAt) return 1;
      if (!second.followUpAt) return -1;
      return (
        new Date(first.followUpAt).getTime() -
        new Date(second.followUpAt).getTime()
      );
    })
    .slice(0, 2);
  const chartTrends =
    dashboardRange === "7D"
      ? dashboardData?.analytics.trends.slice(-7)
      : dashboardData?.analytics.trends;
  const dateRange = formatDateRange(
    chartTrends?.[0]?.date,
    chartTrends?.[chartTrends.length - 1]?.date,
  );
  const answerRate = dashboardMetrics?.totalCalls
    ? Math.round(
        (dashboardMetrics.answeredCalls / dashboardMetrics.totalCalls) * 100,
      )
    : 0;
  const availabilityTone =
    displayedAvailability === "Available"
      ? "bg-status-available-bg text-status-available-text"
      : displayedAvailability === "On Call"
        ? "bg-status-on-call-bg text-status-on-call-text"
        : displayedAvailability === "Busy"
          ? "bg-status-busy-bg text-status-busy-text"
          : displayedAvailability === "Break"
            ? "bg-status-break-bg text-status-break-text"
            : "bg-status-offline-bg text-status-offline-text";
  const availabilityDotTone =
    displayedAvailability === "Available"
      ? "bg-status-available-dot"
      : displayedAvailability === "On Call"
        ? "bg-status-on-call-dot"
        : displayedAvailability === "Busy"
            ? "bg-status-busy-dot"
            : displayedAvailability === "Break"
              ? "bg-status-break-dot"
              : "bg-status-offline-dot";
  const profileInitials =
    user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "U";

  function renderAvailabilityForm(id: string, className = "") {
    const isMenuOpen = openAvailabilityMenuId === id;

    return (
      <form
        className={`relative flex items-center gap-1.5 ${className}`}
        data-availability-control=""
        onBlur={(event) => {
          if (
            openAvailabilityMenuId === id &&
            (!(event.relatedTarget instanceof Node) ||
              !event.currentTarget
                .querySelector("[data-availability-trigger]")
                ?.parentElement?.contains(event.relatedTarget))
          ) {
            setOpenAvailabilityMenuId(null);
          }
        }}
        onSubmit={updateAvailability}
      >
        <div className="relative" id={id}>
          <button
            aria-controls={`${id}-options`}
            aria-expanded={isMenuOpen}
            aria-haspopup="listbox"
            aria-label={`Availability status: ${availabilityStatus}, last updated ${new Date(
              availabilityUpdatedAt,
            ).toLocaleString()}`}
            data-availability-trigger=""
            className={`inline-flex h-9 min-w-[132px] items-center gap-2 rounded-[10px] border border-border bg-surface px-2.5 text-[12px] font-medium transition-[border-color,box-shadow] hover:border-brand-700/50 focus:border-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-700/15 disabled:cursor-not-allowed disabled:opacity-75 ${availabilityTone} ${
              availabilityStatus === "On Call" || !isOnline
                ? "cursor-not-allowed"
                : "cursor-pointer"
            }`}
            disabled={availabilityStatus === "On Call" || !isOnline}
            onClick={() =>
              setOpenAvailabilityMenuId((openId) =>
                openId === id ? null : id,
              )
            }
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setOpenAvailabilityMenuId(id);
                window.requestAnimationFrame(() => {
                  document
                    .getElementById(`${id}-options`)
                    ?.querySelector<HTMLButtonElement>('[aria-selected="true"]')
                    ?.focus();
                });
              }
            }}
            type="button"
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${availabilityDotTone}`} />
            <span className="min-w-0 flex-1 truncate text-left">
              {availabilityStatus}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                isMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {isMenuOpen && (
            <div
              aria-label="Availability status options"
              className="absolute left-0 top-[calc(100%+8px)] z-50 min-w-full w-[176px] rounded-xl border border-border bg-surface p-1.5 shadow-[0_8px_24px_rgba(7,21,15,0.12)]"
              id={`${id}-options`}
              role="listbox"
            >
              {availabilityOptions.map((status) => {
                const isSelected = availabilityStatus === status;
                const optionDotTone =
                  status === "Available"
                    ? "bg-status-available-dot"
                    : status === "Busy"
                      ? "bg-status-busy-dot"
                      : "bg-status-break-dot";
                return (
                  <button
                    aria-selected={isSelected}
                    className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-700 ${
                      isSelected
                        ? "bg-brand-100 text-brand-900"
                        : "text-text hover:bg-surface-soft"
                    }`}
                    key={status}
                    onClick={() => {
                      setAvailabilityStatus(status);
                      setOpenAvailabilityMenuId(null);
                      document
                        .getElementById(id)
                        ?.querySelector<HTMLButtonElement>(
                          "[data-availability-trigger]",
                        )
                        ?.focus();
                    }}
                    onKeyDown={(event) => {
                      const options = document
                        .getElementById(`${id}-options`)
                        ?.querySelectorAll<HTMLButtonElement>(
                          '[role="option"]',
                        );
                      const currentIndex = availabilityOptions.indexOf(status);

                      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        const direction = event.key === "ArrowDown" ? 1 : -1;
                        const nextIndex =
                          (currentIndex + direction + availabilityOptions.length) %
                          availabilityOptions.length;
                        options?.[nextIndex]?.focus();
                      } else if (event.key === "Home") {
                        event.preventDefault();
                        options?.[0]?.focus();
                      } else if (event.key === "End") {
                        event.preventDefault();
                        options?.[options.length - 1]?.focus();
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        setOpenAvailabilityMenuId(null);
                        document
                          .getElementById(id)
                          ?.querySelector<HTMLButtonElement>(
                            "[data-availability-trigger]",
                          )
                          ?.focus();
                      }
                    }}
                    role="option"
                    type="button"
                  >
                    <span className={`h-2 w-2 shrink-0 rounded-full ${optionDotTone}`} />
                    <span>{status}</span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="ml-auto h-3.5 w-3.5"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <button
          aria-label="Save availability"
          className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-border bg-surface text-text-2 transition-colors hover:bg-brand-50 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
          disabled={
            availabilityPending ||
            !isOnline ||
            availabilityStatus === "On Call"
          }
          title={availabilityPending ? "Saving..." : "Save availability"}
          type="submit"
        >
          <Check aria-hidden="true" className="h-4 w-4" />
        </button>
      </form>
    );
  }

  return (
    <DashboardShell
      headerActions={renderAvailabilityForm("agent-dashboard-availability-header")}
      isSigningOut={logoutPending}
      notificationCount={dashboardData?.unreadCount}
      onSignOut={logout}
      user={user}
    >
      {isProfilePage ? (
        <>
          <section className="relative isolate overflow-hidden rounded-[16px] bg-brand-900 px-5 py-6 text-surface shadow-none sm:px-7 sm:py-8">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -top-10 h-64 w-[55%] opacity-20"
              fill="none"
              viewBox="0 0 480 260"
            >
              <path
                d="M0 194C65 194 73 66 137 66s73 132 137 132 74-88 138-88 45 34 68 34"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M0 222C65 222 73 94 137 94s73 132 137 132 74-88 138-88 45 34 68 34"
                stroke="currentColor"
                strokeWidth="1"
              />
              <circle cx="137" cy="66" r="5" fill="currentColor" />
              <circle cx="274" cy="198" r="5" fill="currentColor" />
              <circle cx="412" cy="110" r="5" fill="currentColor" />
            </svg>
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
              <div
                aria-hidden="true"
                className="grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full border-4 border-surface/25 bg-surface text-2xl font-bold text-brand-900 shadow-sm"
              >
                {profileInitials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-surface/70">
                  Account profile
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-[-0.04em] sm:text-[28px]">
                  Welcome, {user.name}
                </h1>
                <p className="mt-1 text-sm text-surface/80">{user.email}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-surface/15 px-3 py-1 text-xs font-semibold capitalize">
                    {user.role}
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-surface/15 px-3 py-1 text-xs font-semibold">
                    <span className={`h-2 w-2 rounded-full ${availabilityDotTone}`} />
                    {displayedAvailability}
                  </span>
                </div>
              </div>
              <p className="max-w-xs text-sm leading-6 text-surface/75 sm:ml-auto">
                Manage your workspace profile and password.
              </p>
            </div>
          </section>

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
            <div className="space-y-5">
              <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                <div className="border-b border-border pb-4">
                  <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                    Profile
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-muted">
                    Update your display name. Your sign-in email is managed by your
                    workspace.
                  </p>
                </div>
                <form className="mt-5 space-y-4" onSubmit={updateProfile}>
                  <label className="block text-[13px] font-semibold text-text">
                    Name
                    <input
                      autoComplete="name"
                      className="mt-[7px] block h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                      maxLength={100}
                      onChange={(event) => setName(event.target.value)}
                      required
                      value={name}
                    />
                  </label>
                  <label className="block text-[13px] font-semibold text-text">
                    Email
                    <input
                      className="mt-[7px] block h-11 w-full rounded-[10px] border border-border bg-surface-soft px-3 text-ink outline-none read-only:text-muted focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                      readOnly
                      value={user.email}
                    />
                  </label>
                  <button
                    className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-foreground bg-brand-900 px-[18px] text-sm font-semibold text-surface transition-colors hover:border-ink-secondary hover:bg-brand-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15 disabled:cursor-not-allowed disabled:opacity-55"
                    disabled={profilePending}
                    type="submit"
                  >
                    {profilePending ? "Saving..." : "Save profile"}
                  </button>
                </form>
              </section>

              <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                <div className="border-b border-border pb-4">
                  <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                    Change password
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-muted">
                    Use at least 8 characters. You’ll need to sign in again afterward.
                  </p>
                </div>
                <form className="mt-5 space-y-4" onSubmit={changePassword}>
                  <div>
                    <label
                      className="block text-[13px] font-semibold text-text"
                      htmlFor="profile-current-password"
                    >
                      Current password
                    </label>
                    <div className="relative mt-[7px]">
                      <input
                        autoComplete="current-password"
                        className="block h-11 w-full rounded-[10px] border border-border bg-surface px-3 pr-11 text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                        id="profile-current-password"
                        onChange={(event) => setCurrentPassword(event.target.value)}
                        required
                        type={showCurrentPassword ? "text" : "password"}
                        value={currentPassword}
                      />
                      <button
                        aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-700"
                        onClick={() => setShowCurrentPassword((shown) => !shown)}
                        type="button"
                      >
                        {showCurrentPassword ? (
                          <EyeOff aria-hidden="true" className="h-4 w-4" />
                        ) : (
                          <Eye aria-hidden="true" className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label
                      className="block text-[13px] font-semibold text-text"
                      htmlFor="profile-new-password"
                    >
                      New password
                    </label>
                    <div className="relative mt-[7px]">
                      <input
                        autoComplete="new-password"
                        className="block h-11 w-full rounded-[10px] border border-border bg-surface px-3 pr-11 text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                        id="profile-new-password"
                        minLength={8}
                        onChange={(event) => setNewPassword(event.target.value)}
                        required
                        type={showNewPassword ? "text" : "password"}
                        value={newPassword}
                      />
                      <button
                        aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-700"
                        onClick={() => setShowNewPassword((shown) => !shown)}
                        type="button"
                      >
                        {showNewPassword ? (
                          <EyeOff aria-hidden="true" className="h-4 w-4" />
                        ) : (
                          <Eye aria-hidden="true" className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  {passwordMessage && (
                    <div className="rounded-lg border border-border bg-surface-soft px-3 py-2.5 text-[13px] leading-5 text-text">
                      <Link
                        className="text-[13px] font-semibold text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15"
                        href="/login"
                      >
                        Go to sign in
                      </Link>
                    </div>
                  )}
                  <button
                    className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-foreground bg-brand-900 px-[18px] text-sm font-semibold text-surface transition-colors hover:border-ink-secondary hover:bg-brand-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15 disabled:cursor-not-allowed disabled:opacity-55"
                    disabled={passwordPending}
                    type="submit"
                  >
                    {passwordPending ? "Updating..." : "Update password"}
                  </button>
                </form>
              </section>
            </div>

            <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
              <div className="border-b border-border pb-4">
                <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                  Availability
                </h2>
                <p className="mt-1 text-[13px] leading-5 text-muted">
                  Last updated {new Date(availabilityUpdatedAt).toLocaleString()}
                </p>
              </div>
              <form className="mt-4" onSubmit={updateAvailability}>
                <div
                  aria-label="Availability status"
                  className="space-y-2"
                  role="group"
                >
                  {allAvailabilityStatuses.map((status) => {
                    const isAutomatic = status === "On Call" || status === "Offline";
                    const isSelected = displayedAvailability === status;
                    const dotTone =
                      status === "Available"
                        ? "bg-status-available-dot"
                        : status === "On Call"
                          ? "bg-status-on-call-dot"
                          : status === "Busy"
                            ? "bg-status-busy-dot"
                            : status === "Break"
                              ? "bg-status-break-dot"
                              : "bg-status-offline-dot";
                    const isDisabled =
                      isAutomatic ||
                      availabilityPending ||
                      !isOnline ||
                      availabilityStatus === "On Call";

                    return (
                      <button
                        aria-pressed={isSelected}
                        className={`flex min-h-[54px] w-full items-center gap-3 rounded-xl border px-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
                          isSelected
                            ? "border-brand-700 bg-brand-50"
                            : "border-border bg-surface hover:bg-surface-soft"
                        } ${isDisabled ? "cursor-not-allowed opacity-75" : ""}`}
                        disabled={isDisabled}
                        key={status}
                        onClick={() => setAvailabilityStatus(status)}
                        type="button"
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotTone}`} />
                        <span className="flex-1 text-sm font-semibold text-text">
                          {status}
                        </span>
                        {isAutomatic ? (
                          <span className="rounded-full bg-surface-soft px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                            Automatic
                          </span>
                        ) : null}
                        <span
                          aria-hidden="true"
                          className={`grid h-4 w-4 place-items-center rounded-full border ${
                            isSelected
                              ? "border-brand-900 bg-brand-900 text-surface"
                              : "border-border bg-surface"
                          }`}
                        >
                          {isSelected ? <Check className="h-3 w-3" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-foreground bg-brand-900 px-4 text-sm font-semibold text-surface transition-colors hover:border-ink-secondary hover:bg-brand-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15 disabled:cursor-not-allowed disabled:opacity-55"
                  disabled={
                    availabilityPending ||
                    !isOnline ||
                    availabilityStatus === "On Call"
                  }
                  type="submit"
                >
                  {availabilityPending ? "Saving..." : "Save availability"}
                </button>
              </form>
            </section>
          </div>
        </>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[23px]">
                Good morning, {user.name}
              </h1>
              <p className="mt-1 text-[12px] leading-5 text-text-2">
                Your recent call activity and follow-ups at a glance.
              </p>
            </div>
            {renderAvailabilityForm("agent-dashboard-availability-mobile", "lg:hidden")}
          </section>

          {dashboardError && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-coral-soft bg-coral-soft px-4 py-3 text-[13px] text-status-missed-text"
              role="alert"
            >
              <span>{dashboardError}</span>
              <button
                className="min-h-9 rounded-lg px-3 font-semibold underline underline-offset-2"
                onClick={() => setDashboardRetry((retry) => retry + 1)}
                type="button"
              >
                Try again
              </button>
            </div>
          )}

          <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2.35fr)_minmax(280px,1fr)]">
            <div className="min-w-0 space-y-4">
          <section
            aria-label="Call summary for the last 30 days"
            className="grid overflow-hidden rounded-[14px] border border-border bg-surface shadow-none sm:grid-cols-2 lg:grid-cols-5"
          >
            {[
              {
                label: "My total calls",
                value: dashboardMetrics?.totalCalls,
                detail: "Last 30 days",
              },
              {
                label: "Answered calls",
                value: dashboardMetrics?.answeredCalls,
                detail: `${answerRate}% answer rate`,
              },
              {
                label: "Missed calls",
                value: dashboardMetrics?.missedCalls,
                detail: "Last 30 days",
              },
              {
                label: "Total talk time",
                value: dashboardMetrics
                  ? formatTalkTime(dashboardMetrics.totalTalkTimeSeconds)
                  : undefined,
                detail: "Connected time · last 30 days",
              },
              {
                label: "Follow-ups flagged",
                value: dashboardMetrics?.followUpsRequired,
                detail: `${followUpCalls.length} due today`,
              },
            ].map((metric, index) => (
              <article
                className={`min-w-0 border-border px-4 py-4 sm:px-5 ${
                  index < 4 ? "lg:border-r" : ""
                } ${
                  index % 2 === 0 && index < 4
                    ? "sm:border-r"
                    : "sm:border-r-0"
                } ${
                  index < 4 ? "border-b lg:border-b-0" : ""
                }`}
                key={metric.label}
              >
                <p className="text-[11px] font-medium text-text-2">
                  {metric.label}
                </p>
                {dashboardLoading && !dashboardData ? (
                  <span
                    aria-label="Loading"
                    className="mt-2 block h-8 w-16 animate-pulse rounded-md bg-surface-soft"
                    role="status"
                  />
                ) : (
                  <p className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.04em] text-ink font-display">
                    {metric.value ?? "—"}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-muted">{metric.detail}</p>
              </article>
            ))}
          </section>

              <section className="rounded-[14px] border border-border bg-surface p-4 shadow-none sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-100 text-brand-900">
                      <TrendingUp
                        aria-hidden="true"
                        className="h-[18px] w-[18px]"
                      />
                    </span>
                    <div>
                      <h2 className="text-[16px] font-semibold text-ink">
                        {dashboardRange === "7D"
                          ? "Calls this week"
                          : "Call activity"}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-muted">
                        Incoming and outgoing call activity
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      aria-label="Calls chart period"
                      className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-border bg-surface-soft p-0.5"
                      role="group"
                    >
                      {(["7D", "30D", "12W"] as const).map((range) => (
                        <button
                          aria-pressed={dashboardRange === range}
                          className={`min-h-8 rounded-full px-3 text-[11px] font-semibold transition-colors ${
                            dashboardRange === range
                              ? "bg-brand-900 text-white"
                              : "text-text-2 hover:text-ink"
                          }`}
                          key={range}
                          onClick={() => setDashboardRange(range)}
                          type="button"
                        >
                          {range}
                        </button>
                      ))}
                    </div>
                    <span className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-3 text-[11px] font-medium text-text-2">
                      <CalendarDays
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      />
                      {dateRange}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-text-2">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-chart-incoming" />
                    Incoming
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-chart-outgoing" />
                    Outgoing
                  </span>
                </div>
                {dashboardLoading && !dashboardData ? (
                  <div
                    aria-label="Loading call chart"
                    className="mt-4 h-56 animate-pulse rounded-lg bg-surface-soft"
                    role="status"
                  />
                ) : (
                  <CallsTrendChart
                    range={dashboardRange}
                    trends={dashboardData?.analytics.trends ?? []}
                  />
                )}
              </section>

              <section className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
                  <div>
                    <h2 className="text-[15px] font-semibold text-ink">
                      Recent calls
                    </h2>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Your latest call records
                    </p>
                  </div>
                  <Link
                    className="text-[11px] font-semibold text-brand-700 hover:text-brand-900"
                    href="/dashboard/calls"
                  >
                    View all calls
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[690px] border-collapse text-left">
                    <thead className="bg-surface-soft/70">
                      <tr className="text-[10px] font-medium text-muted">
                        <th className="px-4 py-2.5 font-medium sm:px-5">Customer</th>
                        <th className="px-3 py-2.5 font-medium">Direction</th>
                        <th className="px-3 py-2.5 font-medium">Status</th>
                        <th className="px-3 py-2.5 font-medium">Duration</th>
                        <th className="px-3 py-2.5 font-medium">Disposition</th>
                        <th className="px-4 py-2.5 font-medium sm:px-5">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {recentCalls.map((call) => {
                        const otherPartyNumber =
                          call.direction === "Outgoing"
                            ? call.receiverNumber
                            : call.callerNumber;
                        const customerName =
                          call.customer?.fullName ??
                          otherPartyNumber ??
                          "Unknown caller";
                        const statusTone =
                          call.status === "Completed" || call.status === "Answered"
                            ? "bg-status-available-bg text-status-available-text"
                            : call.status === "Missed" ||
                                call.status === "No Answer" ||
                                call.status === "Failed"
                              ? "bg-status-missed-bg text-status-missed-text"
                              : call.status === "Busy"
                                ? "bg-status-busy-bg text-status-busy-text"
                              : "bg-status-offline-bg text-status-offline-text";
                        return (
                          <tr
                            className="text-[11px] text-text"
                            key={call.id}
                          >
                            <td className="px-4 py-3 sm:px-5">
                              <Link
                                className="flex min-w-0 items-center gap-2.5 hover:text-brand-700"
                                href={
                                  call.customer
                                    ? `/dashboard/customers/${call.customer.id}`
                                    : `/dashboard/calls/${call.id}`
                                }
                              >
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-100 text-[9px] font-semibold text-brand-900">
                                  {getCustomerInitials(customerName)}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate font-semibold">
                                    {customerName}
                                  </span>
                                  {call.customer && (
                                    <span className="mt-0.5 block text-[10px] text-muted">
                                      {otherPartyNumber}
                                    </span>
                                  )}
                                </span>
                              </Link>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                  call.direction === "Incoming"
                                    ? "bg-status-on-call-bg text-status-on-call-text"
                                    : "bg-status-outgoing-bg text-status-outgoing-text"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    call.direction === "Incoming"
                                      ? "bg-status-on-call-dot"
                                      : "bg-status-outgoing-dot"
                                  }`}
                                />
                                {call.direction}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusTone}`}
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                {call.status}
                              </span>
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {formatCallDuration(
                                call.status === "Answered" &&
                                  call.answeredAt &&
                                  callClock
                                  ? Math.max(
                                      0,
                                      Math.floor(
                                        (callClock -
                                          new Date(call.answeredAt).getTime()) /
                                          1000,
                                      ),
                                    )
                                  : call.durationSeconds,
                              )}
                            </td>
                            <td className="max-w-36 truncate px-3 py-3 text-text-2">
                              {call.disposition || "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted sm:px-5">
                              {formatCallTime(call.startedAt)}
                            </td>
                          </tr>
                        );
                      })}
                      {!dashboardLoading && !recentCalls.length && (
                        <tr>
                          <td
                            className="px-5 py-10 text-center text-sm text-muted"
                            colSpan={6}
                          >
                            No calls have been recorded yet.
                          </td>
                        </tr>
                      )}
                      {dashboardLoading && !dashboardData && (
                        <tr>
                          <td
                            className="px-5 py-10 text-center text-sm text-muted"
                            colSpan={6}
                          >
                            Loading recent calls…
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            <aside className="min-w-0 space-y-4">
              <section className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                    Follow-ups due today
                    </h2>
                    <p className="mt-0.5 text-[11px] text-muted">
                    Callbacks scheduled for today
                    </p>
                  </div>
                  <span className="text-[11px] text-muted">
                    {followUpCalls.length} of{" "}
                    {dashboardMetrics?.followUpsRequired ?? "—"}
                  </span>
                </div>
                <div className="divide-y divide-border">
                  {followUpCalls.map((call) => {
                    const customerName =
                      call.customer?.fullName ?? "Unknown caller";
                    return (
                      <div
                        className="flex items-center gap-2.5 px-4 py-3"
                        key={call.id}
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-[10px] font-semibold text-brand-900">
                          {getCustomerInitials(customerName)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <Link
                            className="block truncate text-[12px] font-semibold text-ink hover:text-brand-700"
                            href={
                              call.customer
                                ? `/dashboard/customers/${call.customer.id}`
                                : `/dashboard/calls/${call.id}`
                            }
                          >
                            {customerName}
                          </Link>
                          <p className="mt-0.5 truncate text-[10px] text-text-2">
                            {call.callRegarding || call.disposition || "Follow-up"}{" "}
                            · {formatCallTime(call.followUpAt)}
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-accent-orange">
                            {formatDueStatus(call.followUpAt)}
                          </p>
                        </div>
                        <Link
                          aria-label={`Open ${customerName} follow-up`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-brand-900 text-white transition-colors hover:bg-brand-700"
                          href={`/dashboard/calls/${call.id}`}
                        >
                          <Phone aria-hidden="true" className="h-4 w-4" />
                        </Link>
                      </div>
                    );
                  })}
                  {!dashboardLoading && !followUpCalls.length && (
                    <p className="px-4 py-7 text-center text-[12px] text-muted">
                      No recent calls are marked for follow-up.
                    </p>
                  )}
                  {dashboardLoading && !dashboardData && (
                    <p className="px-4 py-7 text-center text-[12px] text-muted">
                      Loading follow-ups…
                    </p>
                  )}
                </div>
                <Link
                  className="block border-t border-border px-4 py-3 text-[11px] font-semibold text-brand-700 hover:bg-brand-50"
                  href="/dashboard/calls"
                >
                  View call records
                </Link>
              </section>

              <section className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <Bell
                      aria-hidden="true"
                      className="h-4 w-4 text-brand-700"
                    />
                    <h2 className="text-[14px] font-semibold text-ink">
                      Notifications
                    </h2>
                  </div>
                  <span className="text-[11px] text-muted">
                    {dashboardData
                      ? `${dashboardData.unreadCount} unread`
                      : "—"}
                  </span>
                </div>
                <div className="divide-y divide-border">
                  {dashboardData?.notifications.map((notification) => {
                    const NotificationIcon = getNotificationIcon(
                      notification.type,
                    );
                    const iconTone =
                      notification.type === "call_completed"
                        ? "bg-status-available-bg text-status-available-text"
                        : notification.type === "missed_call"
                          ? "bg-status-missed-bg text-status-missed-text"
                          : notification.type === "follow_up"
                            ? "bg-status-busy-bg text-status-busy-text"
                            : notification.type === "system_alert"
                              ? "bg-status-on-call-bg text-status-on-call-text"
                              : "bg-brand-100 text-brand-700";
                    return (
                      <Link
                        className="flex items-start gap-2.5 px-4 py-2 transition-colors hover:bg-brand-50"
                        href={notification.href || "/dashboard/notifications"}
                        key={notification.id}
                      >
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-[9px] ${iconTone}`}
                        >
                          <NotificationIcon
                            aria-hidden="true"
                            className="h-4 w-4"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[10px] font-semibold text-ink">
                              {notification.title}
                            </span>
                            {!notification.readAt && (
                              <span
                                aria-label="Unread"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-coral"
                              />
                            )}
                          </span>
                          <span className="mt-0.5 block truncate text-[10px] leading-3 text-muted">
                            {notification.message}
                          </span>
                          <span className="mt-0.5 block text-[10px] leading-3 text-muted">
                            {formatRelativeTime(notification.createdAt)}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                  {!dashboardLoading &&
                    dashboardData?.notifications.length === 0 && (
                      <p className="px-4 py-7 text-center text-[12px] text-muted">
                        You’re all caught up.
                      </p>
                    )}
                  {dashboardLoading && !dashboardData && (
                    <p className="px-4 py-7 text-center text-[12px] text-muted">
                      Loading notifications…
                    </p>
                  )}
                </div>
              </section>

            </aside>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
