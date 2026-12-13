"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
} from "lucide-react";
import DashboardShell from "./dashboard-shell";
import { useAppReady } from "@/components/app-ready-context";
import { useRealtime } from "@/components/realtime-provider";
import { useToastState } from "@/components/use-toast-state";

type AvailabilityStatus =
  | "Available"
  | "On Call"
  | "Busy"
  | "Break"
  | "Offline";

interface DashboardUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
  availabilityStatus: AvailabilityStatus;
  availabilityUpdatedAt: string;
}

interface ManagedAgent {
  id: string;
  name: string;
  email: string;
  role: "agent";
  isActive: boolean;
  availabilityStatus: AvailabilityStatus;
  availabilityUpdatedAt: string;
  isOnline: boolean;
  createdAt: string;
}

interface AgentActivity {
  _id: string;
  action:
    | "account_created"
    | "profile_updated"
    | "account_activated"
    | "account_deactivated"
    | "availability_changed";
  actorName: string;
  previousValue?: string;
  newValue?: string;
  createdAt: string;
}

interface MonitoringCall {
  id: string;
  direction: "Incoming" | "Outgoing";
  status: string;
  source: "manual" | "provider";
  callerNumber: string;
  receiverNumber: string;
  startedAt: string;
  answeredAt: string | null;
  durationSeconds: number;
  customer: {
    id: string;
    fullName: string;
    primaryPhone: string;
  } | null;
  agent: { id: string; name: string } | null;
  recordings: { id: string; status: string; durationSeconds: number | null }[];
  recordingAvailable: boolean;
}

interface MonitoringAgent {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  availabilityStatus: AvailabilityStatus;
  availabilityUpdatedAt: string;
  activeCallId: string | null;
  calls: number;
  completedCalls: number;
  missedCalls: number;
  durationSeconds: number;
}

interface SupervisorMonitoring {
  generatedAt: string;
  periodStart: string;
  summary: {
    activeCalls: number;
    totalAgents: number;
    onlineAgents: number;
    availableAgents: number;
    onCallAgents: number;
    busyAgents: number;
    breakAgents: number;
    offlineAgents: number;
    callsLast24Hours: number;
    missedCallsLast24Hours: number;
    missedCallsThisWeek: number;
    callsThisWeek: number;
    completedCallsThisWeek: number;
    completionRateThisWeek: number;
  };
  agents: MonitoringAgent[];
  activeCalls: MonitoringCall[];
  missedCalls: MonitoringCall[];
  recentCalls: MonitoringCall[];
  activities: {
    id: string;
    agentId: string;
    agentName: string;
    actorName: string;
    action: AgentActivity["action"];
    previousValue: string;
    newValue: string;
    createdAt: string;
  }[];
}

interface Pagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

interface SupervisorDashboardProps {
  user: DashboardUser;
}

const availabilityOptions: AvailabilityStatus[] = [
  "Available",
  "On Call",
  "Busy",
  "Break",
  "Offline",
];

const emptyPagination: Pagination = {
  page: 1,
  limit: 10,
  totalCount: 0,
  totalPages: 1,
};

function availabilityClasses(status: AvailabilityStatus) {
  switch (status) {
    case "Available":
      return "border-status-available-bg bg-status-available-bg text-status-available-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-available-dot";
    case "On Call":
      return "border-status-on-call-bg bg-status-on-call-bg text-status-on-call-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-on-call-dot";
    case "Busy":
      return "border-status-busy-bg bg-status-busy-bg text-status-busy-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-busy-dot";
    case "Break":
      return "border-status-break-bg bg-status-break-bg text-status-break-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-break-dot";
    case "Offline":
      return "border-status-offline-bg bg-status-offline-bg text-status-offline-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-offline-dot";
  }
}

function activityDescription(
  activity: Pick<AgentActivity, "action" | "previousValue" | "newValue">,
) {
  switch (activity.action) {
    case "account_created":
      return "Agent account created";
    case "profile_updated":
      return `Profile name changed${activity.previousValue ? ` from ${activity.previousValue}` : ""}${activity.newValue ? ` to ${activity.newValue}` : ""}`;
    case "account_activated":
      return "Account activated";
    case "account_deactivated":
      return "Account deactivated";
    case "availability_changed":
      return `Availability changed from ${activity.previousValue} to ${activity.newValue}`;
  }
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString();
}

function formatCallDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}

function getLiveCallDuration(call: MonitoringCall, now: number) {
  if (call.status !== "Answered" || !call.answeredAt) {
    return call.durationSeconds;
  }
  return Math.max(
    0,
    Math.floor((now - new Date(call.answeredAt).getTime()) / 1000),
  );
}

export default function SupervisorDashboard({
  user,
}: SupervisorDashboardProps) {
  const signalAppReady = useAppReady();
  const { socket } = useRealtime();
  const router = useRouter();
  const pathname = usePathname();
  const isAgentsPage = pathname === "/dashboard/agents";
  const isAgentDetailsPage = pathname.startsWith("/dashboard/agents/");
  const agentId = isAgentDetailsPage
    ? pathname.slice("/dashboard/agents/".length)
    : "";
  const [inviteEmail, setInviteEmail] = useState("");
  const [, setInviteMessage] = useToastState("success");
  const [, setInviteError] = useToastState("error");
  const [invitePending, setInvitePending] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState("");
  const [listPage, setListPage] = useState(1);
  const [agents, setAgents] = useState<ManagedAgent[]>([]);
  const [listPagination, setListPagination] =
    useState<Pagination>(emptyPagination);
  const [listPending, setListPending] = useState(true);
  const [listError, setListError] = useState("");
  const [listRefresh, setListRefresh] = useState(0);
  const [agent, setAgent] = useState<ManagedAgent | null>(null);
  const [loadedAgentId, setLoadedAgentId] = useState("");
  const [agentName, setAgentName] = useState("");
  const [, setAgentMessage] = useToastState("success");
  const [, setAgentError] = useToastState("error");
  const [agentLoadError, setAgentLoadError] = useState("");
  const [agentPending, setAgentPending] = useState(false);
  const [detailRefresh, setDetailRefresh] = useState(0);
  const [activityPending, setActivityPending] = useState(false);
  const [activity, setActivity] = useState<AgentActivity[]>([]);
  const [loadedActivityAgentId, setLoadedActivityAgentId] = useState("");
  const [activityPagination, setActivityPagination] =
    useState<Pagination>(emptyPagination);
  const [activityPage, setActivityPage] = useState(1);
  const [activityRefresh, setActivityRefresh] = useState(0);
  const [activityError, setActivityError] = useState("");
  const [monitoring, setMonitoring] = useState<SupervisorMonitoring | null>(
    null,
  );
  const [monitoringPending, setMonitoringPending] = useState(true);
  const [monitoringError, setMonitoringError] = useState("");
  const [monitoringRefresh, setMonitoringRefresh] = useState(0);
  const [monitoringNow, setMonitoringNow] = useState(0);
  const isSupervisorHome = pathname === "/dashboard";
  const currentAgent = loadedAgentId === agentId ? agent : null;
  const currentActivity =
    loadedActivityAgentId === agentId ? activity : [];
  const currentActivityPagination =
    loadedActivityAgentId === agentId
      ? activityPagination
      : emptyPagination;
  const isActivityLoading =
    activityPending || loadedActivityAgentId !== agentId;

  useEffect(() => {
    if (!isSupervisorHome) {
      return;
    }

    const controller = new AbortController();
    let requestPending = false;
    const loadMonitoring = async (background = false) => {
      if (requestPending) {
        return;
      }
      requestPending = true;
      if (!background) {
        setMonitoringPending(true);
      }

      try {
        const response = await fetch("/api/supervisor/monitoring", {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as
          | (SupervisorMonitoring & { message?: string })
          | { message?: string };
        if (!response.ok || !("summary" in result)) {
          throw new Error(
            "message" in result
              ? result.message || "Unable to load supervisor monitoring."
              : "Unable to load supervisor monitoring.",
          );
        }
        setMonitoring(result);
        setMonitoringError("");
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
        setMonitoringError(
          error instanceof Error
            ? error.message
            : "Unable to load supervisor monitoring.",
        );
      } finally {
        requestPending = false;
        setMonitoringPending(false);
        if (!background && !controller.signal.aborted) {
          signalAppReady();
        }
      }
    };

    const refresh = () => {
      void loadMonitoring(true);
    };
    void loadMonitoring();
    socket?.on("agent:state", refresh);
    socket?.on("call:updated", refresh);
    socket?.on("connect", refresh);
    const fallbackRefresh = window.setInterval(refresh, 15000);

    return () => {
      controller.abort();
      socket?.off("agent:state", refresh);
      socket?.off("call:updated", refresh);
      socket?.off("connect", refresh);
      window.clearInterval(fallbackRefresh);
    };
  }, [
    isSupervisorHome,
    monitoringRefresh,
    setMonitoringError,
    signalAppReady,
    socket,
  ]);

  useEffect(() => {
    if (!isSupervisorHome) {
      return;
    }
    const timer = window.setInterval(() => setMonitoringNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isSupervisorHome]);

  useEffect(() => {
    if (!isAgentsPage) {
      return;
    }

    const controller = new AbortController();
    const query = new URLSearchParams({
      search: searchQuery,
      active: activeFilter,
      page: String(listPage),
      limit: "10",
    });
    if (availabilityFilter) {
      query.set("availability", availabilityFilter);
    }

    let activeRequest = false;
    async function loadAgents(background = false) {
      if (activeRequest) return;
      activeRequest = true;
      if (!background) {
        setListPending(true);
        setListError("");
      }
      try {
        const response = await fetch(`/api/users?${query}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result: {
          message?: string;
          agents?: ManagedAgent[];
          pagination?: Pagination;
        } = await response.json();

        if (!response.ok || !result.agents || !result.pagination) {
          throw new Error(result.message || "Could not load agents.");
        }

        setAgents(result.agents);
        setListPagination(result.pagination);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setListError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load agents.",
          );
        }
      } finally {
        activeRequest = false;
        if (!controller.signal.aborted && !background) {
          setListPending(false);
        }
      }
    }

    void loadAgents();
    const refresh = () => void loadAgents(true);
    socket?.on("agent:state", refresh);
    socket?.on("connect", refresh);
    const presenceRefresh = window.setInterval(refresh, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(presenceRefresh);
      socket?.off("agent:state", refresh);
      socket?.off("connect", refresh);
    };
  }, [
    activeFilter,
    availabilityFilter,
    isAgentsPage,
    listPage,
    listRefresh,
    setListError,
    socket,
    searchQuery,
  ]);

  useEffect(() => {
    if (!agentId) {
      return;
    }

    const controller = new AbortController();

    async function loadAgentDetails() {
      setAgentLoadError("");

      try {
        const response = await fetch(
          `/api/users/${encodeURIComponent(agentId)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        const result: { message?: string; user?: ManagedAgent } =
          await response.json();

        if (!response.ok || !result.user) {
          throw new Error(result.message || "Could not load this agent.");
        }

        setAgent(result.user);
        setLoadedAgentId(agentId);
        setAgentName(result.user.name);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setAgentLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load this agent.",
          );
        }
      }
    }

    void loadAgentDetails();
    const refresh = (event?: { agentId: string }) => {
      if (!event || event.agentId === agentId) void loadAgentDetails();
    };
    const refreshOnConnect = () => refresh();
    socket?.on("agent:state", refresh);
    socket?.on("connect", refreshOnConnect);
    const presenceRefresh = window.setInterval(refreshOnConnect, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(presenceRefresh);
      socket?.off("agent:state", refresh);
      socket?.off("connect", refreshOnConnect);
    };
  }, [agentId, detailRefresh, setAgentLoadError, socket]);

  useEffect(() => {
    if (!agentId) {
      return;
    }

    const controller = new AbortController();

    async function loadAgentActivity() {
      setActivityPending(true);
      setActivityError("");

      try {
        const query = new URLSearchParams({
          page: String(activityPage),
          limit: "10",
        });
        const response = await fetch(
          `/api/users/${encodeURIComponent(agentId)}/activity?${query}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        const result: {
          message?: string;
          activity?: AgentActivity[];
          pagination?: Pagination;
        } = await response.json();

        if (!response.ok || !result.activity || !result.pagination) {
          throw new Error(result.message || "Could not load agent activity.");
        }

        setActivity(result.activity);
        setLoadedActivityAgentId(agentId);
        setActivityPagination(result.pagination);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setActivityError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load agent activity.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setActivityPending(false);
        }
      }
    }

    void loadAgentActivity();
    const refresh = (event?: { agentId: string }) => {
      if (!event || event.agentId === agentId) void loadAgentActivity();
    };
    const refreshOnConnect = () => refresh();
    socket?.on("agent:state", refresh);
    socket?.on("connect", refreshOnConnect);
    return () => {
      controller.abort();
      socket?.off("agent:state", refresh);
      socket?.off("connect", refreshOnConnect);
    };
  }, [activityPage, activityRefresh, agentId, setActivityError, socket]);

  async function inviteAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteMessage("");
    setInviteError("");
    setInvitePending(true);

    try {
      const response = await fetch("/api/auth/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: inviteEmail }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not send the invitation.");
      }

      setInviteMessage(result.message || "Invitation sent.");
      setInviteEmail("");
      setListRefresh((refresh) => refresh + 1);
    } catch (submitError) {
      setInviteError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send the invitation.",
      );
    } finally {
      setInvitePending(false);
    }
  }

  async function updateAgentName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agent) {
      return;
    }

    setAgentMessage("");
    setAgentError("");
    setAgentPending(true);
    try {
      const response = await fetch(`/api/users/${encodeURIComponent(agent.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name: agentName }),
      });
      const result: { message?: string; user?: Partial<ManagedAgent> } =
        await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not update this agent.");
      }

      setAgent((current) =>
        current ? { ...current, ...result.user } : current,
      );
      if (result.user.name) {
        setAgentName(result.user.name);
      }
      setAgentMessage("Agent profile updated.");
      setActivityRefresh((refresh) => refresh + 1);
      setListRefresh((refresh) => refresh + 1);
    } catch (updateError) {
      setAgentError(
        updateError instanceof Error
          ? updateError.message
          : "Could not update this agent.",
      );
    } finally {
      setAgentPending(false);
    }
  }

  async function toggleAgentStatus() {
    if (!agent) {
      return;
    }

    setAgentMessage("");
    setAgentError("");
    setAgentPending(true);
    try {
      const response = await fetch(
        `/api/users/${encodeURIComponent(agent.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ isActive: !agent.isActive }),
        },
      );
      const result: { message?: string; user?: Partial<ManagedAgent> } =
        await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not change account status.");
      }

      setAgent((current) =>
        current ? { ...current, ...result.user } : current,
      );
      setAgentMessage(
        result.user.isActive ? "Agent account activated." : "Agent account deactivated.",
      );
      setActivityRefresh((refresh) => refresh + 1);
      setListRefresh((refresh) => refresh + 1);
    } catch (statusError) {
      setAgentError(
        statusError instanceof Error
          ? statusError.message
          : "Could not change account status.",
      );
    } finally {
      setAgentPending(false);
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
      setAgentError(
        logoutError instanceof Error
          ? logoutError.message
          : "Could not sign out.",
      );
    } finally {
      setLogoutPending(false);
    }
  }

  return (
    <DashboardShell
      isSigningOut={logoutPending}
      onSignOut={logout}
      user={user}
    >
      {isAgentsPage ? (
        <>
          <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Supervisor workspace
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-[-0.04em]">
              Agent management
            </h1>
            <p className="mt-2 text-[13px] leading-5 text-muted">
              Invite agents, review availability, and manage account access.
            </p>
          </section>

          <div className="mt-5 grid grid-cols-1 gap-[18px] lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
            <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                    Agent directory
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-muted">
                    {listPagination.totalCount}{" "}
                    {listPagination.totalCount === 1 ? "agent" : "agents"} in
                    your workspace
                  </p>
                </div>
                <button
                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={listPending}
                  onClick={() => setListRefresh((refresh) => refresh + 1)}
                  type="button"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 ${listPending ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              </div>

              <form
                className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  setListPage(1);
                  setSearchQuery(searchInput.trim());
                }}
              >
                <label className="block text-xs font-semibold text-text sm:col-span-2 xl:col-span-1">
                  Search agents
                  <span className="relative mt-1.5 block">
                    <Search
                      aria-hidden="true"
                      className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    />
                    <input
                      className="h-10 w-full rounded-[10px] border border-border bg-surface pl-9 pr-3 text-sm text-ink outline-none placeholder:text-placeholder focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                      maxLength={100}
                      onChange={(event) => setSearchInput(event.target.value)}
                      placeholder="Name or email"
                      value={searchInput}
                    />
                  </span>
                </label>
                <label className="block text-xs font-semibold text-text">
                  Account
                  <select
                    className="mt-1.5 h-10 w-full rounded-[10px] border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                    onChange={(event) => {
                      setActiveFilter(event.target.value);
                      setListPage(1);
                    }}
                    value={activeFilter}
                  >
                    <option value="all">All accounts</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-text">
                  Availability
                  <select
                    className="mt-1.5 h-10 w-full rounded-[10px] border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                    onChange={(event) => {
                      setAvailabilityFilter(event.target.value);
                      setListPage(1);
                    }}
                    value={availabilityFilter}
                  >
                    <option value="">All statuses</option>
                    {availabilityOptions.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="inline-flex min-h-10 items-center justify-center self-end rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15"
                  type="submit"
                >
                  Search
                </button>
              </form>

              {listError && (
                <p
                  aria-live="polite"
                  className="mt-4 rounded-lg border border-border bg-surface-soft px-3 py-2.5 text-[13px] leading-5 text-text"
                  role="alert"
                >
                  {listError}
                </p>
              )}

              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[650px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase tracking-[0.12em] text-muted">
                      <th className="px-3 py-3 font-semibold">Agent</th>
                      <th className="px-3 py-3 font-semibold">Availability</th>
                      <th className="px-3 py-3 font-semibold">Account</th>
                      <th className="px-3 py-3 font-semibold">Last updated</th>
                      <th className="px-3 py-3 font-semibold">
                        <span className="sr-only">Details</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {listPending ? (
                      <tr>
                        <td
                          className="px-3 py-8 text-center text-sm text-muted"
                          colSpan={5}
                        >
                          Loading agents...
                        </td>
                      </tr>
                    ) : agents.length === 0 ? (
                      <tr>
                        <td
                          className="px-3 py-8 text-center text-sm text-muted"
                          colSpan={5}
                        >
                          No agents match these filters.
                        </td>
                      </tr>
                    ) : (
                      agents.map((managedAgent) => (
                        <tr
                          className="border-b border-border last:border-0"
                          key={managedAgent.id}
                        >
                          <td className="px-3 py-3.5">
                            <p className="text-sm font-semibold text-ink">
                              {managedAgent.name}
                            </p>
                            <p className="mt-1 text-xs text-muted">
                              {managedAgent.email}
                            </p>
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${availabilityClasses(managedAgent.availabilityStatus)}`}
                            >
                              {managedAgent.availabilityStatus}
                            </span>
                          </td>
                          <td className="px-3 py-3.5">
                            <span className="text-sm text-text">
                              {managedAgent.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-xs text-muted">
                            {formatDateTime(managedAgent.availabilityUpdatedAt)}
                          </td>
                          <td className="px-3 py-3.5 text-right">
                            <Link
                              className="inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                              href={`/dashboard/agents/${managedAgent.id}`}
                            >
                              View details
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-xs text-muted">
                  {listPagination.totalCount === 0
                    ? "No agents to display"
                    : `Page ${listPagination.page} of ${listPagination.totalPages} · ${listPagination.totalCount} total`}
                </p>
                <div className="flex gap-2">
                  <button
                    aria-label="Previous page"
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-45"
                    disabled={listPending || listPagination.page <= 1}
                    onClick={() => setListPage((page) => Math.max(1, page - 1))}
                    type="button"
                  >
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    aria-label="Next page"
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-45"
                    disabled={
                      listPending ||
                      listPagination.page >= listPagination.totalPages
                    }
                    onClick={() =>
                      setListPage((page) =>
                        Math.min(listPagination.totalPages, page + 1),
                      )
                    }
                    type="button"
                  >
                    Next
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>

            <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
              <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                Invite an agent
              </h2>
              <p className="mt-1 text-[13px] leading-5 text-muted">
                Send a secure invitation. The agent will create their password
                before their account is activated.
              </p>
              <form className="mt-6 space-y-4" onSubmit={inviteAgent}>
                <label className="block text-[13px] font-semibold text-text">
                  Work email
                  <input
                    autoComplete="email"
                    className="mt-[7px] block h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                    onChange={(event) => setInviteEmail(event.target.value)}
                    required
                    type="email"
                    value={inviteEmail}
                  />
                </label>
                <button
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-foreground bg-brand-900 px-[18px] text-sm font-semibold text-surface transition-colors hover:border-ink-secondary hover:bg-brand-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15 disabled:cursor-not-allowed disabled:opacity-55"
                  disabled={invitePending}
                  type="submit"
                >
                  {invitePending ? "Sending invitation..." : "Send invitation"}
                </button>
              </form>
            </section>
          </div>
        </>
      ) : isAgentDetailsPage ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                Supervisor workspace
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-[-0.04em]">
                Agent details
              </h1>
            </div>
            <Link
              className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              href="/dashboard/agents"
            >
              Back to agents
            </Link>
            <button
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              onClick={() => {
                setDetailRefresh((refresh) => refresh + 1);
                setActivityRefresh((refresh) => refresh + 1);
              }}
              type="button"
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Refresh details
            </button>
          </div>

          {agentLoadError && (
            <p
              aria-live="polite"
              className="rounded-lg border border-border bg-surface-soft px-3 py-2.5 text-[13px] leading-5 text-text"
              role="alert"
            >
              {agentLoadError}
            </p>
          )}

          {!currentAgent && !agentLoadError ? (
            <section
              aria-label="Loading agent details"
              className="rounded-[14px] border border-border bg-surface p-8 text-center text-sm text-muted shadow-none"
              role="status"
            >
              Loading agent details...
            </section>
          ) : currentAgent ? (
            <>
              <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold tracking-[-0.03em]">
                      {currentAgent.name}
                    </h2>
                    <p className="mt-1 text-sm text-muted">
                      {currentAgent.email}
                    </p>
                    <p className="mt-2 text-xs text-muted">
                      Agent since {formatDateTime(currentAgent.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${availabilityClasses(currentAgent.availabilityStatus)}`}
                    >
                      {currentAgent.availabilityStatus}
                    </span>
                    <span className="rounded-full border border-border bg-surface-soft px-2.5 py-1 text-xs font-semibold text-text">
                      {currentAgent.isActive
                        ? "Active account"
                        : "Inactive account"}
                    </span>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
                <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                  <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                    Agent information
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-muted">
                    Update the agent&apos;s display name and account access.
                  </p>
                  <form className="mt-5 space-y-4" onSubmit={updateAgentName}>
                    <label className="block text-[13px] font-semibold text-text">
                      Name
                      <input
                        autoComplete="name"
                        className="mt-[7px] block h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                        maxLength={100}
                        onChange={(event) => setAgentName(event.target.value)}
                        required
                        value={agentName}
                      />
                    </label>
                    <label className="block text-[13px] font-semibold text-text">
                      Email
                      <input
                        className="mt-[7px] block h-11 w-full rounded-[10px] border border-border bg-surface-soft px-3 text-muted outline-none"
                        readOnly
                        value={currentAgent.email}
                      />
                    </label>
                    <button
                      className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-foreground bg-brand-900 px-[18px] text-sm font-semibold text-surface transition-colors hover:border-ink-secondary hover:bg-brand-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15 disabled:cursor-not-allowed disabled:opacity-55"
                      disabled={agentPending}
                      type="submit"
                    >
                      {agentPending ? "Saving..." : "Save changes"}
                    </button>
                  </form>
                  <div className="mt-5 border-t border-border pt-4">
                    <p className="text-sm font-semibold">
                      {currentAgent.isActive
                        ? "This agent can sign in."
                        : "This agent cannot sign in while inactive."}
                    </p>
                    <button
                      className="mt-3 inline-flex min-h-10 items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15 disabled:cursor-not-allowed disabled:opacity-55"
                      disabled={agentPending}
                      onClick={toggleAgentStatus}
                      type="button"
                    >
                      {agentPending
                        ? "Updating..."
                        : currentAgent.isActive
                          ? "Deactivate account"
                          : "Activate account"}
                    </button>
                  </div>
                </section>

                <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                  <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                    Availability
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-muted">
                    Agents update their own availability from their dashboard.
                  </p>
                  <div className="mt-5 rounded-xl border border-border bg-surface-soft p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                      Current status
                    </p>
                    <span
                      className={`mt-3 inline-flex rounded-full border px-3 py-1.5 text-sm font-semibold ${availabilityClasses(currentAgent.availabilityStatus)}`}
                    >
                      {currentAgent.availabilityStatus}
                    </span>
                    <p className="mt-3 text-xs text-muted">
                      Last updated{" "}
                      {formatDateTime(currentAgent.availabilityUpdatedAt)}
                    </p>
                  </div>
                </section>
              </div>

              <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                <div>
                  <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                    Activity history
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-muted">
                    Account, profile, and availability changes for this agent.
                  </p>
                </div>
                {activityError && (
                  <p
                    aria-live="polite"
                    className="mt-4 rounded-lg border border-border bg-surface-soft px-3 py-2.5 text-[13px] leading-5 text-text"
                    role="alert"
                  >
                    {activityError}
                  </p>
                )}
                <ol className="mt-5 divide-y divide-border-subtle">
                  {isActivityLoading ? (
                    <li
                      aria-live="polite"
                      className="py-6 text-center text-sm text-muted"
                      role="status"
                    >
                      Loading activity...
                    </li>
                  ) : currentActivity.length === 0 ? (
                    <li className="py-6 text-center text-sm text-muted">
                      No activity has been recorded yet.
                    </li>
                  ) : (
                    currentActivity.map((entry) => (
                      <li
                        className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
                        key={entry._id}
                      >
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {activityDescription(entry)}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            By {entry.actorName}
                          </p>
                        </div>
                        <time
                          className="text-xs text-muted"
                          dateTime={entry.createdAt}
                        >
                          {formatDateTime(entry.createdAt)}
                        </time>
                      </li>
                    ))
                  )}
                </ol>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <p className="text-xs text-muted">
                    {currentActivityPagination.totalCount === 0
                      ? "No activity to display"
                      : `Page ${currentActivityPagination.page} of ${currentActivityPagination.totalPages} · ${currentActivityPagination.totalCount} events`}
                  </p>
                  <div className="flex gap-2">
                    <button
                      aria-label="Previous activity page"
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-45"
                      disabled={
                        isActivityLoading ||
                        currentActivityPagination.page <= 1
                      }
                      onClick={() =>
                        setActivityPage((page) => Math.max(1, page - 1))
                      }
                      type="button"
                    >
                      <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                      Previous
                    </button>
                    <button
                      aria-label="Next activity page"
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold text-ink hover:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-45"
                      disabled={
                        isActivityLoading ||
                        currentActivityPagination.page >=
                          currentActivityPagination.totalPages
                      }
                      onClick={() =>
                        setActivityPage((page) =>
                          Math.min(
                            currentActivityPagination.totalPages,
                            page + 1,
                          ),
                        )
                      }
                      type="button"
                    >
                      Next
                      <ChevronRight aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </section>
            </>
          ) : null}
        </div>
      ) : (
        <>
          <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-7">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                  Supervisor dashboard
                </p>
                <h1 className="mt-2 text-2xl font-bold tracking-[-0.04em]">
                  Welcome back, {user.name}
                </h1>
                <p className="mt-2 text-[13px] leading-5 text-muted">
                  Live team activity and call performance for your workspace.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-foreground bg-brand-900 px-4 text-sm font-semibold text-surface transition-colors hover:bg-brand-700"
                  href="/dashboard/agents"
                >
                  Manage agents
                </Link>
                <Link
                  className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-soft"
                  href="/dashboard/profile"
                >
                  Your profile
                </Link>
                <button
                  aria-label="Refresh supervisor monitoring"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-soft disabled:opacity-50"
                  disabled={monitoringPending}
                  onClick={() => setMonitoringRefresh((value) => value + 1)}
                  type="button"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`h-4 w-4 ${monitoringPending ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              </div>
            </div>
          </section>

          {monitoringError ? (
            <div
              className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-coral-soft bg-coral-soft p-4 text-sm text-status-missed-text sm:flex-row sm:items-center"
              role="alert"
            >
              <p>{monitoringError}</p>
              <button
                className="font-semibold underline underline-offset-2"
                onClick={() => setMonitoringRefresh((value) => value + 1)}
                type="button"
              >
                Try again
              </button>
            </div>
          ) : null}

          {monitoringPending && !monitoring ? (
            <div className="mt-5 rounded-[14px] border border-border bg-surface p-8 text-center text-sm text-muted shadow-none">
              Loading live monitoring…
            </div>
          ) : null}

          {monitoring ? (
            <>
              <section
                aria-label="Team monitoring summary"
                className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
              >
                {[
                  {
                    label: "Active calls",
                    value: monitoring.summary.activeCalls,
                    detail: "Calls currently in progress",
                  },
                  {
                    label: "Available agents",
                    value: `${monitoring.summary.availableAgents} / ${monitoring.summary.totalAgents}`,
                    detail: `${monitoring.summary.onlineAgents} agents online`,
                  },
                  {
                    label: "Missed calls (24h)",
                    value: monitoring.summary.missedCallsLast24Hours,
                    detail: `${monitoring.summary.callsLast24Hours} calls in the last 24 hours`,
                  },
                  {
                    label: "Call completion (7d)",
                    value: `${monitoring.summary.completionRateThisWeek}%`,
                    detail: `${monitoring.summary.completedCallsThisWeek} of ${monitoring.summary.callsThisWeek} calls completed`,
                  },
                ].map((item) => (
                  <article
                    className="rounded-[14px] border border-border bg-surface p-5 shadow-none"
                    key={item.label}
                  >
                    <p className="text-sm font-medium text-muted">
                      {item.label}
                    </p>
                    <p className="mt-2 text-3xl font-bold tracking-[-0.04em] font-display text-ink">
                      {item.value}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {item.detail}
                    </p>
                  </article>
                ))}
              </section>

              <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
                <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                        Active calls
                      </h2>
                      <p className="mt-1 text-xs text-muted">
                        Live call status and connected duration.
                      </p>
                    </div>
                    <Link
                      className="text-xs font-semibold text-ink underline underline-offset-4"
                      href="/dashboard/calls"
                    >
                      All calls
                    </Link>
                  </div>
                  {monitoring.activeCalls.length ? (
                    <ul className="mt-4 divide-y divide-border-subtle">
                      {monitoring.activeCalls.map((call) => (
                        <li
                          className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                          key={call.id}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {call.customer?.fullName ||
                                (call.direction === "Outgoing"
                                  ? "Outbound call"
                                  : "Inbound call")}
                              <span className="ml-2 text-xs font-normal text-muted">
                                {call.direction}
                              </span>
                            </p>
                            <p className="mt-1 truncate text-xs text-muted">
                              {call.direction === "Outgoing"
                                ? call.receiverNumber
                                : call.callerNumber}
                              {" · "}
                              {call.agent?.name || "Unassigned"} · {call.status}
                              {call.status === "Answered"
                                ? ` · ${formatCallDuration(getLiveCallDuration(call, monitoringNow))}`
                                : ""}
                            </p>
                          </div>
                          <Link
                            className="shrink-0 text-xs font-semibold text-ink underline underline-offset-4"
                            href={`/dashboard/calls/${call.id}`}
                          >
                            View call
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-5 rounded-lg bg-surface-soft p-4 text-sm text-muted">
                      No calls are active right now.
                    </p>
                  )}
                </section>

                <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                        Missed calls
                      </h2>
                      <p className="mt-1 text-xs text-muted">
                        Recent missed calls requiring follow-up.
                      </p>
                    </div>
                    <Link
                      className="text-xs font-semibold text-ink underline underline-offset-4"
                      href="/dashboard/calls/history"
                    >
                      Call history
                    </Link>
                  </div>
                  {monitoring.missedCalls.length ? (
                    <ul className="mt-4 divide-y divide-border-subtle">
                      {monitoring.missedCalls.map((call) => (
                        <li
                          className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                          key={call.id}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {call.customer?.fullName ||
                                (call.direction === "Outgoing"
                                  ? "Outbound call"
                                  : "Inbound call")}
                            </p>
                            <p className="mt-1 truncate text-xs text-muted">
                              {call.direction} ·{" "}
                              {call.agent?.name || "No agent assigned"} ·{" "}
                              {formatDateTime(call.startedAt)}
                            </p>
                          </div>
                          <Link
                            className="shrink-0 text-xs font-semibold text-ink underline underline-offset-4"
                            href={`/dashboard/calls/${call.id}`}
                          >
                            Review
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-5 rounded-lg bg-surface-soft p-4 text-sm text-muted">
                      No missed calls have been recorded.
                    </p>
                  )}
                </section>
              </div>

              <section className="mt-5 rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                  <div>
                    <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                      Agent performance
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      Call activity for the last seven days, with current live
                      availability.
                    </p>
                  </div>
                  <p className="text-xs text-muted">
                    {monitoring.summary.missedCallsThisWeek} missed calls this
                    week
                  </p>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs text-muted">
                        <th className="pb-3 pr-4 font-medium">Agent</th>
                        <th className="pb-3 pr-4 font-medium">Availability</th>
                        <th className="pb-3 pr-4 font-medium">Calls</th>
                        <th className="pb-3 pr-4 font-medium">Completed</th>
                        <th className="pb-3 pr-4 font-medium">Missed</th>
                        <th className="pb-3 font-medium">Talk time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {[...monitoring.agents]
                        .sort(
                          (first, second) =>
                            second.calls - first.calls ||
                            first.name.localeCompare(second.name),
                        )
                        .map((agent) => (
                          <tr key={agent.id}>
                            <td className="py-3 pr-4">
                              <Link
                                className="font-semibold text-ink hover:underline"
                                href={`/dashboard/agents/${agent.id}`}
                              >
                                {agent.name}
                              </Link>
                              {!agent.isActive ? (
                                <span className="ml-2 text-xs text-muted">
                                  Inactive
                                </span>
                              ) : null}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${availabilityClasses(agent.availabilityStatus)}`}
                              >
                                {agent.availabilityStatus}
                              </span>
                            </td>
                            <td className="py-3 pr-4">{agent.calls}</td>
                            <td className="py-3 pr-4">
                              {agent.completedCalls}
                            </td>
                            <td className="py-3 pr-4">{agent.missedCalls}</td>
                            <td className="py-3">
                              {formatCallDuration(agent.durationSeconds)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                {monitoring.agents.length === 0 ? (
                  <p className="mt-4 text-sm text-muted">
                    No agents are registered yet.
                  </p>
                ) : null}
              </section>

              <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
                <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                        Recent calls
                      </h2>
                      <p className="mt-1 text-xs text-muted">
                        Recent call outcomes and recording availability.
                      </p>
                    </div>
                    <Link
                      className="text-xs font-semibold text-ink underline underline-offset-4"
                      href="/dashboard/calls/history"
                    >
                      Full history
                    </Link>
                  </div>
                  {monitoring.recentCalls.length ? (
                    <ul className="mt-4 divide-y divide-border-subtle">
                      {monitoring.recentCalls.map((call) => (
                        <li
                          className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                          key={call.id}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {call.customer?.fullName ||
                                call.customer?.primaryPhone ||
                                "Unknown caller"}
                              <span className="ml-2 text-xs font-normal text-muted">
                                {call.status}
                              </span>
                            </p>
                            <p className="mt-1 truncate text-xs text-muted">
                              {call.direction === "Outgoing"
                                ? call.receiverNumber
                                : call.callerNumber}
                              {" · "}
                              {call.direction} · {call.agent?.name || "No agent"}{" "}
                              · {formatDateTime(call.startedAt)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            {call.recordingAvailable ? (
                              <span className="text-xs font-medium text-status-available-text">
                                Recording
                              </span>
                            ) : null}
                            <Link
                              className="text-xs font-semibold text-ink underline underline-offset-4"
                              href={`/dashboard/calls/${call.id}`}
                            >
                              Details
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-5 rounded-lg bg-surface-soft p-4 text-sm text-muted">
                      No calls have been recorded yet.
                    </p>
                  )}
                </section>

                <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                        Agent activity
                      </h2>
                      <p className="mt-1 text-xs text-muted">
                        Latest account, profile, and availability events.
                      </p>
                    </div>
                    <Link
                      className="text-xs font-semibold text-ink underline underline-offset-4"
                      href="/dashboard/agents"
                    >
                      Team
                    </Link>
                  </div>
                  {monitoring.activities.length ? (
                    <ol className="mt-4 divide-y divide-border-subtle">
                      {monitoring.activities.map((entry) => (
                        <li className="py-3" key={entry.id}>
                          <p className="text-sm text-ink">
                            <Link
                              className="font-semibold hover:underline"
                              href={`/dashboard/agents/${entry.agentId}`}
                            >
                              {entry.agentName}
                            </Link>{" "}
                            {activityDescription(entry)}
                          </p>
                          <time
                            className="mt-1 block text-xs text-muted"
                            dateTime={entry.createdAt}
                          >
                            {formatDateTime(entry.createdAt)}
                          </time>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-5 rounded-lg bg-surface-soft p-4 text-sm text-muted">
                      No agent activity has been recorded yet.
                    </p>
                  )}
                </section>
              </div>
              <p className="mt-4 text-right text-xs text-muted">
                Updated {formatDateTime(monitoring.generatedAt)} · Performance
                period starts {formatDateTime(monitoring.periodStart)}
              </p>
            </>
          ) : null}
        </>
      )}
    </DashboardShell>
  );
}
