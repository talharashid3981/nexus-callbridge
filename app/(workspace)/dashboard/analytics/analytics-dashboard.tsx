"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import type { DashboardUser } from "../dashboard-session-page";
import DashboardShell from "../dashboard-shell";

type AnalyticsInterval = "daily" | "weekly" | "monthly";

interface AnalyticsMetrics {
  totalCalls: number;
  incomingCalls: number;
  outgoingCalls: number;
  answeredCalls: number;
  missedCalls: number;
  totalTalkTimeSeconds: number;
  averageCallDurationSeconds: number;
  followUpsRequired?: number;
}

interface TrendEntry {
  date: string;
  totalCalls: number;
  incomingCalls: number;
  outgoingCalls: number;
  answeredCalls: number;
  missedCalls: number;
}

interface AgentPerformance {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  totalCalls: number;
  incomingCalls: number;
  outgoingCalls: number;
  answeredCalls: number;
  missedCalls: number;
  totalTalkTimeSeconds: number;
  averageCallDurationSeconds: number;
}

interface AnalyticsData {
  role: DashboardUser["role"];
  interval: AnalyticsInterval;
  period: {
    start: string;
    end: string;
    timeZone: string;
  };
  metrics: AnalyticsMetrics;
  trends: TrendEntry[];
  agentPerformance?: AgentPerformance[];
}

const intervalOptions: {
  value: AnalyticsInterval;
  label: string;
  detail: string;
}[] = [
  { value: "daily", label: "Daily", detail: "30 days" },
  { value: "weekly", label: "Weekly", detail: "12 weeks" },
  { value: "monthly", label: "Monthly", detail: "12 months" },
];

function formatNumber(value: number) {
  return new Intl.NumberFormat().format(value);
}

function formatDuration(seconds: number) {
  const totalSeconds = Math.max(0, Math.round(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}

function formatPeriod(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatBucketLabel(value: string, interval: AnalyticsInterval) {
  const date = new Date(value);
  if (interval === "daily") {
    return new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
  }
  if (interval === "weekly") {
    return new Intl.DateTimeFormat(undefined, {
      month: "numeric",
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

function getPeriodDescription(interval: AnalyticsInterval) {
  if (interval === "daily") return "Daily totals · last 30 days";
  if (interval === "weekly") return "Weekly totals · last 12 weeks";
  return "Monthly totals · last 12 months";
}

function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="min-w-0 px-5 py-5 sm:px-[22px]">
      <p className="text-[13px] font-medium text-text-2">{label}</p>
      <p className="mt-2 text-[28px] font-medium leading-[1.2] tracking-[-0.04em] font-display text-ink">
        {value}
      </p>
      <p className="mt-1 text-[13px] leading-[1.5] text-muted">{detail}</p>
    </article>
  );
}

function TrendChart({
  trends,
  interval,
}: {
  trends: TrendEntry[];
  interval: AnalyticsInterval;
}) {
  const maximum = Math.max(1, ...trends.map((trend) => trend.totalCalls));

  return (
    <div className="mt-5 overflow-x-auto pb-2">
      <div
        aria-label={`${getPeriodDescription(interval)}; bars are split into incoming and outgoing calls`}
        className="flex h-56 min-w-[760px] items-end gap-2 border-b border-border px-1"
        role="list"
      >
        {trends.map((trend) => {
          const height = trend.totalCalls
            ? Math.max(3, (trend.totalCalls / maximum) * 100)
            : 1;
          const incomingHeight = trend.totalCalls
            ? (trend.incomingCalls / trend.totalCalls) * 100
            : 0;
          const outgoingHeight = trend.totalCalls
            ? (trend.outgoingCalls / trend.totalCalls) * 100
            : 0;

          return (
            <div
              aria-label={`${formatPeriod(trend.date)}: ${trend.totalCalls} total calls, ${trend.incomingCalls} incoming, ${trend.outgoingCalls} outgoing, ${trend.answeredCalls} answered, ${trend.missedCalls} missed`}
              className="flex h-full min-w-5 flex-1 flex-col items-center justify-end gap-2"
              key={trend.date}
              role="listitem"
              title={`${formatPeriod(trend.date)}: ${trend.totalCalls} calls (${trend.incomingCalls} incoming, ${trend.outgoingCalls} outgoing)`}
            >
              <span className="text-[11px] font-medium text-muted">
                {trend.totalCalls || ""}
              </span>
              <div className="flex h-[75%] w-full items-end justify-center">
                <div
                  className="flex w-full max-w-7 flex-col-reverse overflow-hidden rounded-t-md bg-brand-100"
                  style={{ height: `${height}%` }}
                >
                  <span
                    className="block shrink-0 bg-chart-incoming"
                    style={{ height: `${incomingHeight}%` }}
                  />
                  <span
                    className="block shrink-0 bg-chart-outgoing"
                    style={{ height: `${outgoingHeight}%` }}
                  />
                </div>
              </div>
              <span className="whitespace-nowrap text-[11px] text-muted">
                {formatBucketLabel(trend.date, interval)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AnalyticsDashboard({
  user,
}: {
  user: DashboardUser;
}) {
  const router = useRouter();
  const [interval, setInterval] = useState<AnalyticsInterval>("daily");
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [pending, setPending] = useState(true);
  const [logoutPending, setLogoutPending] = useState(false);
  const [error, setError] = useState("");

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
      setError(
        logoutError instanceof Error
          ? logoutError.message
          : "Could not sign out.",
      );
    } finally {
      setLogoutPending(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadAnalytics() {
      setPending(true);
      setError("");
      setData(null);
      try {
        const response = await fetch(
          `/api/analytics?interval=${encodeURIComponent(interval)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        const result = (await response.json()) as
          | (AnalyticsData & { message?: string })
          | { message?: string };
        if (!response.ok || !("metrics" in result)) {
          throw new Error(
            "message" in result
              ? result.message || "Unable to load analytics."
              : "Unable to load analytics.",
          );
        }
        if (active) setData(result);
      } catch (loadError) {
        if (!active || controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load analytics.",
        );
      } finally {
        if (active) setPending(false);
      }
    }

    void loadAnalytics();
    return () => {
      active = false;
      controller.abort();
    };
  }, [interval, refreshKey, router, setError]);

  const metrics = data?.metrics;
  const supervisorCards = metrics
    ? [
        {
          label: "Total calls",
          value: formatNumber(metrics.totalCalls),
          detail: "All recorded call attempts in this period",
        },
        {
          label: "Incoming calls",
          value: formatNumber(metrics.incomingCalls),
          detail: "Incoming direction",
        },
        {
          label: "Outgoing calls",
          value: formatNumber(metrics.outgoingCalls),
          detail: "Outgoing direction",
        },
        {
          label: "Answered calls",
          value: formatNumber(metrics.answeredCalls),
          detail: "Answered or completed",
        },
        {
          label: "Missed calls",
          value: formatNumber(metrics.missedCalls),
          detail: "Calls with Missed status",
        },
        {
          label: "Average call duration",
          value: formatDuration(metrics.averageCallDurationSeconds),
          detail: "Completed calls only; connected time",
        },
      ]
    : [];
  const agentCards = metrics
    ? [
        {
          label: "My total calls",
          value: formatNumber(metrics.totalCalls),
          detail: "Calls attributed to your agent account in this period",
        },
        {
          label: "Answered calls",
          value: formatNumber(metrics.answeredCalls),
          detail: "Answered or completed",
        },
        {
          label: "Missed calls",
          value: formatNumber(metrics.missedCalls),
          detail: "Calls with Missed status",
        },
        {
          label: "Total talk time",
          value: formatDuration(metrics.totalTalkTimeSeconds),
          detail: "Stored connected duration for answered calls",
        },
        {
          label: "Average call duration",
          value: formatDuration(metrics.averageCallDurationSeconds),
          detail: "Completed calls only; connected time",
        },
        {
          label: "Follow-ups flagged",
          value: formatNumber(metrics.followUpsRequired ?? 0),
          detail: "All calls attributed to your account marked for follow-up",
        },
      ]
    : [];

  return (
    <DashboardShell
      isSigningOut={logoutPending}
      onSignOut={logout}
      user={user}
    >
      <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:px-[22px] sm:py-5">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-[27px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">
              {user.role === "supervisor"
                ? "Team performance"
                : "My call analytics"}
            </h1>
            <p className="mt-1 text-[13px] leading-[1.5] text-text-2">
              Your call performance over the selected reporting period.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              aria-label="Analytics reporting interval"
              className="inline-flex rounded-[12px] border border-border bg-surface-soft p-1"
              role="group"
            >
              {intervalOptions.map((option) => (
                <button
                  aria-pressed={interval === option.value}
                  className={`h-10 rounded-[10px] px-3 font-sans text-[14px] font-medium transition-colors ${
                    interval === option.value
                      ? "bg-surface text-ink shadow-[0_1px_3px_rgba(7,21,15,0.12)]"
                      : "text-muted hover:text-ink"
                  }`}
                  key={option.value}
                  onClick={() => setInterval(option.value)}
                  type="button"
                >
                  <span>{option.label}</span>
                  <span className="ml-1 hidden sm:inline">
                    · {option.detail}
                  </span>
                </button>
              ))}
            </div>
            <button
              aria-label="Refresh analytics"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-[15px] font-sans text-[14px] font-medium text-ink transition-colors hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-50"
              disabled={pending}
              onClick={() => setRefreshKey((value) => value + 1)}
              type="button"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${pending ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <div
          className="mt-5 flex flex-col justify-between gap-3 rounded-[14px] border border-coral-soft bg-coral-soft p-4 text-[13px] text-status-missed-text sm:flex-row sm:items-center"
          role="alert"
        >
          <p>{error}</p>
          <button
            className="font-sans text-[14px] font-medium underline underline-offset-2"
            onClick={() => setRefreshKey((value) => value + 1)}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : null}

      {pending && !data ? (
        <div
          className="mt-5 rounded-[14px] border border-border bg-surface p-8 text-center text-[13px] text-muted shadow-none"
          role="status"
        >
          Calculating analytics from call records…
        </div>
      ) : null}

      {data && metrics ? (
        <>
          <section
            aria-label="Call metrics"
            className="mt-5 grid overflow-hidden rounded-[14px] border border-border bg-surface shadow-none sm:grid-cols-2 sm:divide-x sm:divide-border xl:grid-cols-6 xl:divide-x"
          >
            {(user.role === "supervisor" ? supervisorCards : agentCards).map(
              (card) => (
                <MetricCard key={card.label} {...card} />
              ),
            )}
          </section>

          <section className="mt-5 rounded-[14px] border border-border bg-surface p-5 shadow-none sm:px-[22px] sm:py-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-display text-[16px] font-medium text-ink">
                  Call trends
                </h2>
                <p className="mt-1 text-[13px] leading-[1.5] text-muted">
                  {getPeriodDescription(data.interval)} · {formatPeriod(data.period.start)} –{" "}
                  {formatPeriod(data.period.end)}
                </p>
              </div>
              <div
                aria-label="Chart legend"
                className="flex flex-wrap gap-4 text-[13px] text-muted"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-chart-incoming" />
                  Incoming
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-chart-outgoing" />
                  Outgoing
                </span>
              </div>
            </div>
            {data.trends.length ? (
              <TrendChart interval={data.interval} trends={data.trends} />
            ) : (
              <p className="mt-5 rounded-[10px] bg-surface-soft p-4 text-[13px] text-muted">
                No calls were recorded in this reporting period.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-[13px] text-muted">
              <span>{formatNumber(metrics.totalCalls)} total calls</span>
              <span>{formatNumber(metrics.answeredCalls)} answered</span>
              <span>{formatNumber(metrics.missedCalls)} missed</span>
            </div>
          </section>

          {user.role === "supervisor" ? (
            <section className="mt-5 rounded-[14px] border border-border bg-surface p-5 shadow-none sm:px-[22px] sm:py-5">
              <div>
                <h2 className="font-display text-[16px] font-medium text-ink">
                  Agent-wise performance
                </h2>
                <p className="mt-1 text-[13px] leading-[1.5] text-muted">
                  Per-agent calls within the selected reporting period.
                </p>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-[13px]">
                  <thead className="bg-table-header">
                    <tr className="border-b border-border text-xs text-muted">
                      <th className="px-4 py-2.5 font-medium">Agent</th>
                      <th className="px-3 py-2.5 font-medium">Total</th>
                      <th className="px-3 py-2.5 font-medium">Incoming</th>
                      <th className="px-3 py-2.5 font-medium">Outgoing</th>
                      <th className="px-3 py-2.5 font-medium">Answered</th>
                      <th className="px-3 py-2.5 font-medium">Missed</th>
                      <th className="px-3 py-2.5 font-medium">Talk time</th>
                      <th className="px-4 py-2.5 font-medium">Avg. duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {(data.agentPerformance ?? []).map((agent) => (
                      <tr key={agent.id}>
                        <td className="py-3 pr-4">
                          <span className="font-medium text-ink">
                            {agent.name}
                          </span>
                          {!agent.isActive ? (
                            <span className="ml-2 text-xs text-muted">
                              Inactive
                            </span>
                          ) : null}
                          <span className="mt-0.5 block text-xs text-muted">
                            {agent.email}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          {formatNumber(agent.totalCalls)}
                        </td>
                        <td className="py-3 pr-4">
                          {formatNumber(agent.incomingCalls)}
                        </td>
                        <td className="py-3 pr-4">
                          {formatNumber(agent.outgoingCalls)}
                        </td>
                        <td className="py-3 pr-4">
                          {formatNumber(agent.answeredCalls)}
                        </td>
                        <td className="py-3 pr-4">
                          {formatNumber(agent.missedCalls)}
                        </td>
                        <td className="py-3 pr-4">
                          {formatDuration(agent.totalTalkTimeSeconds)}
                        </td>
                        <td className="py-3">
                          {formatDuration(agent.averageCallDurationSeconds)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(data.agentPerformance ?? []).length === 0 ? (
                <p className="mt-4 text-[13px] text-muted">
                  No agents are registered yet.
                </p>
              ) : null}
            </section>
          ) : null}

          <p className="mt-4 text-right text-xs text-muted">
            {user.role === "agent"
              ? "Call totals include records attributed to your agent account. Follow-up count covers all of your calls flagged for follow-up; call records do not currently track follow-up completion."
              : "Average duration is calculated from completed calls only; talk time is stored connected duration."}
          </p>
        </>
      ) : null}
    </DashboardShell>
  );
}
