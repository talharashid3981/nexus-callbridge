"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  Info,
  PhoneCall,
  Plus,
  Search,
  X,
} from "lucide-react";
import CallRecordingPlayer from "@/components/call-recording-player";
import CallLogForm from "@/components/call-log-form";
import { useRealtime } from "@/components/realtime-provider";
import { useToastState } from "@/components/use-toast-state";
import DashboardSessionPage, {
  type DashboardUser,
} from "../dashboard-session-page";
import DashboardShell from "../dashboard-shell";
import PhoneNumberInput from "@/components/phone-number-input";
import {
  loadAccessibleCustomerOptions,
  loadAgentOptions,
  type ActiveAgentOption,
  type CustomerOption,
} from "@/lib/customers/client";
import {
  activeCallStatuses,
  callDirections,
  callDispositions,
  callOutcomes,
  callStatuses,
  getCallOutcomeFromStatus,
  manualCallStatuses,
  type CallDisposition,
  type CallOutcome,
  type ManualCallStatus,
} from "@/lib/calls/constants";
import type { CallRecordingStatus } from "@/models/CallRecording";

type CallView = "overview" | "history" | "new" | "detail";

interface CallEntry {
  id: string;
  customer: {
    id: string;
    fullName: string;
    primaryPhone: string;
    alternatePhone: string;
    isArchived: boolean;
    assignedAgentId: string | null;
  } | null;
  agent: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  } | null;
  createdBy: { id: string; name: string; email: string } | null;
  direction: (typeof callDirections)[number];
  callerNumber: string;
  receiverNumber: string;
  status: (typeof callStatuses)[number];
  durationSeconds: number;
  startedAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  missedAt: string | null;
  rejectedAt: string | null;
  failureReason: string;
  notes: string;
  callRegarding: string;
  callOutcome: CallOutcome | null;
  disposition: CallDisposition | null;
  followUpRequired: boolean;
  followUpAt: string | null;
  customerFeedback: string;
  recordings: {
    id: string;
    status: CallRecordingStatus;
    durationSeconds: number | null;
    startedAt: string | null;
    completedAt: string | null;
    retentionPolicy: "indefinite";
  }[];
  source: "manual" | "provider";
  createdAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

interface CallFilters {
  search: string;
  direction: string;
  status: string;
  customerId: string;
  agentId: string;
  dateFrom: string;
  dateTo: string;
}

const fieldClass =
  "mt-[7px] block h-11 w-full rounded-[10px] border border-border-input bg-surface px-[14px] text-[14px] text-ink outline-none transition focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15 disabled:cursor-not-allowed disabled:bg-surface-soft";
const labelClass = "block text-[13px] font-medium text-text";
const emptyFilters: CallFilters = {
  search: "",
  direction: "",
  status: "",
  customerId: "",
  agentId: "",
  dateFrom: "",
  dateTo: "",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
}

function formatDuration(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function getDisplayedDuration(call: CallEntry, now: number) {
  if (call.status !== "Answered" || !call.answeredAt) {
    return call.durationSeconds;
  }
  return Math.max(
    0,
    Math.floor((now - new Date(call.answeredAt).getTime()) / 1000),
  );
}

function formatDateTimeLocal(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function statusClass(status: string) {
  switch (status) {
    case "Completed":
    case "Answered":
      return "bg-status-available-bg text-status-available-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-available-dot";
    case "Ringing":
    case "Initiated":
      return "bg-status-on-call-bg text-status-on-call-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-on-call-dot";
    case "Busy":
      return "bg-status-busy-bg text-status-busy-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-busy-dot";
    case "Rejected":
      return "bg-status-offline-bg text-status-offline-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-offline-dot";
    case "Missed":
    case "Failed":
    case "No Answer":
      return "bg-status-missed-bg text-status-missed-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-missed-dot";
    default:
      return "bg-status-offline-bg text-status-offline-text before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] before:bg-status-offline-dot";
  }
}

function directionClass(direction: CallEntry["direction"]) {
  return direction === "Outgoing"
    ? "bg-status-outgoing-bg text-status-outgoing-text"
    : "bg-status-on-call-bg text-status-on-call-text";
}

function CallInteractionEditor({
  call,
  onSaved,
}: {
  call: CallEntry;
  onSaved: (call: CallEntry) => void;
}) {
  const [callRegarding, setCallRegarding] = useState(call.callRegarding);
  const [notes, setNotes] = useState(call.notes);
  const [callOutcome, setCallOutcome] = useState<CallOutcome>(
    call.callOutcome ?? getCallOutcomeFromStatus(call.status) ?? "Other",
  );
  const [disposition, setDisposition] = useState<CallDisposition | "">(
    call.disposition ?? "",
  );
  const [followUpRequired, setFollowUpRequired] = useState(
    call.followUpRequired,
  );
  const [followUpAt, setFollowUpAt] = useState(
    formatDateTimeLocal(call.followUpAt),
  );
  const [customerFeedback, setCustomerFeedback] = useState(
    call.customerFeedback,
  );
  const [saving, setSaving] = useState(false);
  const [, setError] = useToastState("error");
  const [, setMessage] = useToastState("success");

  async function saveInteraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/calls/${encodeURIComponent(call.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          callRegarding,
          notes,
          callOutcome,
          disposition: disposition || null,
          followUpRequired,
          followUpAt:
            followUpRequired && followUpAt
              ? new Date(followUpAt).toISOString()
              : null,
          customerFeedback,
        }),
      });
      const result: { message?: string; call?: CallEntry } =
        await response.json();
      if (!response.ok || !result.call) {
        throw new Error(result.message || "Could not save this interaction.");
      }
      onSaved(result.call);
      setMessage(result.message || "Interaction details saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save this interaction.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="h-fit overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
      <header className="border-b border-border px-4 py-4 sm:px-5">
        <h2 className="font-display text-[16px] font-medium text-ink">
          Update interaction
        </h2>
        <p className="mt-1 text-[13px] leading-[1.5] text-muted">
          Review and edit what happened on this call.
        </p>
      </header>
      <form className="space-y-3.5 p-4 sm:p-5" onSubmit={saveInteraction}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <label className={labelClass}>
            Call outcome
            <select
              className={fieldClass}
              onChange={(event) => {
                const nextOutcome = callOutcomes.find(
                  (item) => item === event.target.value,
                );
                if (nextOutcome) setCallOutcome(nextOutcome);
              }}
              value={callOutcome}
            >
              {callOutcomes.map((outcome) => (
                <option key={outcome} value={outcome}>
                  {outcome}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Call disposition
            <select
              className={fieldClass}
              onChange={(event) => {
                const nextDisposition = callDispositions.find(
                  (item) => item === event.target.value,
                );
                setDisposition(nextDisposition ?? "");
                if (nextDisposition === "Follow-up Required") {
                  setFollowUpRequired(true);
                }
              }}
              value={disposition}
            >
              <option value="">Select a disposition</option>
              {callDispositions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={labelClass}>
          Call subject
          <input
            className={fieldClass}
            maxLength={500}
            onChange={(event) => setCallRegarding(event.target.value)}
            value={callRegarding}
          />
        </label>
        <div>
          <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-text">
            <input
              checked={followUpRequired}
              className="peer sr-only"
              onChange={(event) => {
                const required = event.target.checked;
                setFollowUpRequired(required);
                if (!required) {
                  setFollowUpAt("");
                  if (disposition === "Follow-up Required") setDisposition("");
                }
              }}
              type="checkbox"
            />
            <span
              aria-hidden="true"
              className="relative h-4 w-7 rounded-full bg-border-input transition after:absolute after:left-0.5 after:top-0.5 after:h-3 after:w-3 after:rounded-full after:bg-white after:transition peer-checked:bg-brand-700 peer-checked:after:translate-x-3 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-700"
            />
            Follow-up required
          </label>
          {followUpRequired && (
            <label className={`${labelClass} mt-3`}>
              Follow-up date and time{" "}
              <span className="font-normal text-muted">(optional)</span>
              <input
                className={fieldClass}
                onChange={(event) => setFollowUpAt(event.target.value)}
                type="datetime-local"
                value={followUpAt}
              />
            </label>
          )}
        </div>
        <label className={labelClass}>
          Customer feedback
          <textarea
            className="mt-[7px] block min-h-16 w-full rounded-[10px] border border-border-input bg-surface px-[14px] py-2 text-[14px] text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
            maxLength={2000}
            onChange={(event) => setCustomerFeedback(event.target.value)}
            value={customerFeedback}
          />
        </label>
        <label className={labelClass}>
          Call notes
          <textarea
            className="mt-[7px] block min-h-20 w-full rounded-[10px] border border-border-input bg-surface px-[14px] py-2 text-[14px] text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
            maxLength={5000}
            onChange={(event) => setNotes(event.target.value)}
            value={notes}
          />
        </label>
        <div className="border-t border-border pt-3">
          <button
            className="inline-flex h-10 w-full items-center justify-center rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
            disabled={saving}
            type="submit"
          >
            {saving ? "Saving..." : "Save interaction"}
          </button>
        </div>
      </form>
    </section>
  );
}

function CallManagementContent({
  user,
  view,
  initialCustomerId,
}: {
  user: DashboardUser;
  view: CallView;
  initialCustomerId: string;
}) {
  const { updates } = useRealtime();
  const router = useRouter();
  const pathname = usePathname();
  const callId = view === "detail" ? pathname.split("/").filter(Boolean).at(-1) ?? "" : "";
  const [logoutPending, setLogoutPending] = useState(false);
  const [calls, setCalls] = useState<CallEntry[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    totalCount: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<CallFilters>(emptyFilters);
  const [draftFilters, setDraftFilters] = useState<CallFilters>(emptyFilters);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [agents, setAgents] = useState<ActiveAgentOption[]>([]);
  const [optionsError, setOptionsError] = useState("");
  const [listLoading, setListLoading] = useState(view === "overview" || view === "history");
  const [detailLoading, setDetailLoading] = useState(view === "detail");
  const [loadError, setLoadError] = useState("");
  const [, setError] = useToastState("error");
  const [selectedCall, setSelectedCall] = useState<CallEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [logPanelOpen, setLogPanelOpen] = useState(false);
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [direction, setDirection] =
    useState<(typeof callDirections)[number]>("Incoming");
  const [customerPhoneKind, setCustomerPhoneKind] = useState<
    "primary" | "alternate"
  >("primary");
  const [otherPartyNumber, setOtherPartyNumber] = useState("");
  const [status, setStatus] = useState<ManualCallStatus>("Completed");
  const [startedAt, setStartedAt] = useState("");
  const [durationSeconds, setDurationSeconds] = useState("60");
  const [agentId, setAgentId] = useState("");
  const [callRegarding, setCallRegarding] = useState("");
  const [notes, setNotes] = useState("");
  const [failureReason, setFailureReason] = useState("");
  const [callOutcome, setCallOutcome] = useState<CallOutcome>("Reached");
  const [disposition, setDisposition] = useState<CallDisposition | "">("");
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpAt, setFollowUpAt] = useState("");
  const [customerFeedback, setCustomerFeedback] = useState("");
  const [now, setNow] = useState(0);
  const hasAnsweredCalls =
    selectedCall?.status === "Answered" ||
    calls.some((call) => call.status === "Answered");

  useEffect(() => {
    if (!logPanelOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setLogPanelOpen(false);
      window.requestAnimationFrame(() =>
        document.getElementById("log-call-button")?.focus(),
      );
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [logPanelOpen]);

  useEffect(() => {
    if (!hasAnsweredCalls) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasAnsweredCalls]);

  useEffect(() => {
    if (view === "detail") return;
    const controller = new AbortController();
    async function loadOptions() {
      try {
        const [customerOptions, agentOptions] = await Promise.all([
          loadAccessibleCustomerOptions(controller.signal),
          user.role === "supervisor"
            ? loadAgentOptions(controller.signal, "all")
            : Promise.resolve([]),
        ]);
        if (controller.signal.aborted) return;
        setCustomers(customerOptions);
        setAgents(agentOptions);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setOptionsError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load call form options.",
          );
        }
      }
    }
    void loadOptions();
    return () => controller.abort();
  }, [setOptionsError, user.role, view]);

  useEffect(() => {
    if (view !== "overview" && view !== "history") return;
    const controller = new AbortController();
    let loadingRequest = false;
    async function loadCalls(background = false) {
      if (loadingRequest) return;
      loadingRequest = true;
      if (!background) setListLoading(true);
      setLoadError("");
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
      });
      for (const [key, value] of Object.entries(filters)) {
        if (value) params.set(key, value);
      }
      try {
        const endpoint =
          view === "history" ? "/api/calls/history" : "/api/calls";
        const response = await fetch(`${endpoint}?${params}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result: {
          message?: string;
          calls?: CallEntry[];
          pagination?: Pagination;
        } = await response.json();
        if (!response.ok || !result.calls || !result.pagination) {
          throw new Error(result.message || "Could not load call records.");
        }
        setCalls(result.calls);
        setPagination(result.pagination);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load call records.",
          );
        }
      } finally {
        loadingRequest = false;
        if (!controller.signal.aborted && !background) setListLoading(false);
      }
    }
    void loadCalls();
    const refresh = () => void loadCalls(true);
    updates?.on("poll", refresh);
    return () => {
      controller.abort();
      updates?.off("poll", refresh);
    };
  }, [filters, page, setLoadError, updates, view]);

  useEffect(() => {
    if (view !== "detail") return;
    const controller = new AbortController();
    let loadingRequest = false;
    async function loadCall(background = false) {
      if (loadingRequest) return;
      loadingRequest = true;
      if (!background) {
        setDetailLoading(true);
        setLoadError("");
      }
      try {
        const response = await fetch(`/api/calls/${encodeURIComponent(callId)}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result: { message?: string; call?: CallEntry } =
          await response.json();
        if (!response.ok || !result.call) {
          throw new Error(result.message || "Could not load this call.");
        }
        setSelectedCall(result.call);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load this call.",
          );
        }
      } finally {
        loadingRequest = false;
        if (!controller.signal.aborted && !background) setDetailLoading(false);
      }
    }
    void loadCall();
    const refresh = (event?: { callId: string }) => {
      if (!event || event.callId === callId) void loadCall(true);
    };
    const refreshOnConnect = () => refresh();
    updates?.on("poll", refreshOnConnect);
    return () => {
      controller.abort();
      updates?.off("poll", refreshOnConnect);
    };
  }, [callId, setLoadError, updates, view]);

  async function logout() {
    setLogoutPending(true);
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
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

  async function createCallLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!startedAt) {
      setError("Enter when the call started.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          customerId,
          direction,
          customerPhoneKind,
          otherPartyNumber,
          status,
          startedAt: new Date(startedAt).toISOString(),
          durationSeconds:
            status === "Completed" ? Number(durationSeconds) : 0,
          callRegarding,
          notes,
          failureReason,
          callOutcome,
          disposition: disposition || null,
          followUpRequired,
          followUpAt:
            followUpRequired && followUpAt
              ? new Date(followUpAt).toISOString()
              : null,
          customerFeedback,
          ...(user.role === "supervisor" && agentId ? { agentId } : {}),
        }),
      });
      const result: { message?: string; call?: CallEntry } =
        await response.json();
      if (!response.ok || !result.call) {
        throw new Error(result.message || "Could not save this call log.");
      }
      router.push(`/dashboard/calls/${result.call.id}`);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save this call log.",
      );
    } finally {
      setSaving(false);
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setFilters(draftFilters);
  }

  function resetFilters() {
    setDraftFilters(emptyFilters);
    setFilters(emptyFilters);
    setPage(1);
  }

  function renderCallList(items: CallEntry[], emptyMessage: string) {
    if (listLoading) {
      return (
        <p aria-live="polite" className="py-8 text-center text-[13px] text-muted" role="status">
          Loading call records...
        </p>
      );
    }
    if (items.length === 0) {
      return (
        <p className="py-8 text-center text-[13px] text-muted">
          {emptyMessage}
        </p>
      );
    }
    return (
      <ul className="divide-y divide-border-subtle">
        {items.map((call) => (
          <li
            className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
            key={call.id}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`grid h-6 w-6 place-items-center rounded-[6px] ${directionClass(call.direction)}`}
                >
                  {call.direction === "Outgoing" ? (
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                  )}
                </span>
                <p className="text-[13px] font-medium text-ink">
                  {call.direction} call
                </p>
                <span
                  className={`inline-flex h-6 items-center rounded-[12px] px-2.5 text-xs font-medium ${statusClass(call.status)}`}
                >
                  {call.status}
                </span>
                {call.source === "manual" && (
                  <span className="inline-flex h-6 items-center rounded-[12px] bg-brand-100 px-2.5 text-xs font-medium text-text-2">
                    Manual log
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-[13px] text-text">
                {call.customer?.fullName ??
                  (call.direction === "Outgoing"
                    ? call.receiverNumber
                    : call.callerNumber)}
                {call.customer && (
                  <>
                    {" · "}
                    {call.direction === "Outgoing"
                      ? call.receiverNumber
                      : call.callerNumber}
                  </>
                )}
              </p>
              <p className="mt-1 truncate text-xs text-muted">
                {call.callRegarding || "No call subject"} · Agent:{" "}
                {call.agent?.name ?? "Not assigned"} ·{" "}
                {formatDuration(getDisplayedDuration(call, now))}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {call.callOutcome && (
                  <span className="inline-flex h-6 items-center rounded-[12px] bg-surface-soft px-2.5 text-xs font-medium text-text">
                    Outcome: {call.callOutcome}
                  </span>
                )}
                {call.disposition && (
                  <span className="inline-flex h-6 items-center rounded-[12px] bg-status-outgoing-bg px-2.5 text-xs font-medium text-status-outgoing-text">
                    {call.disposition}
                  </span>
                )}
                {call.followUpRequired && (
                  <span className="inline-flex h-6 items-center rounded-[12px] bg-status-busy-bg px-2.5 text-xs font-medium text-status-busy-text">
                    Follow-up{call.followUpAt ? ` · ${formatDate(call.followUpAt)}` : " required"}
                  </span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
              <time
                className="text-xs text-muted"
                dateTime={call.startedAt}
              >
                {formatDate(call.startedAt)}
              </time>
              <Link
                className="inline-flex h-10 items-center rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium text-ink hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                href={`/dashboard/calls/${call.id}`}
              >
                Details
              </Link>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  function renderCallTable() {
    if (listLoading) {
      return (
        <p
          aria-live="polite"
          className="py-12 text-center text-xs text-muted"
          role="status"
        >
          Loading call records...
        </p>
      );
    }
    if (calls.length === 0) {
      return (
        <p className="py-12 text-center text-xs text-muted">
          No calls match these filters. Log a call after an interaction has
          occurred.
        </p>
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] border-collapse text-left">
          <thead className="bg-table-header">
            <tr className="border-y border-border text-xs font-medium text-muted">
              <th className="px-4 py-2.5 font-medium">Customer &amp; subject</th>
              <th className="px-3 py-2.5 font-medium">Type</th>
              <th className="px-3 py-2.5 font-medium">Duration</th>
              <th className="px-3 py-2.5 font-medium">Caller → Receiver</th>
              <th className="px-3 py-2.5 font-medium">
                Outcome / disposition
              </th>
              <th className="px-3 py-2.5 font-medium">Follow-up</th>
              <th className="px-3 py-2.5 font-medium">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {calls.map((call) => {
              const customerName =
                call.customer?.fullName ??
                (call.direction === "Outgoing"
                  ? call.receiverNumber
                  : call.callerNumber);
              const DirectionIcon =
                call.direction === "Outgoing" ? ArrowUpRight : ArrowDownLeft;
              return (
                <tr
                  className="transition-colors hover:bg-surface-soft/40"
                  key={call.id}
                >
                  <td className="max-w-[200px] px-4 py-2">
                    <Link
                      className="block truncate text-[13px] font-medium text-ink hover:text-brand-700"
                      href={`/dashboard/calls/${call.id}`}
                    >
                      {customerName}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {call.callRegarding || "No call subject"}
                    </p>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`inline-flex h-6 items-center gap-1 rounded-[12px] px-2.5 text-xs font-medium ${directionClass(call.direction)}`}
                      >
                        <DirectionIcon aria-hidden="true" className="h-2.5 w-2.5" />
                        {call.direction}
                      </span>
                      <span
                        className={`inline-flex h-6 items-center rounded-[12px] px-2.5 text-xs font-medium ${statusClass(call.status)}`}
                      >
                        {call.status}
                      </span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-[13px] text-text">
                    {formatDuration(getDisplayedDuration(call, now))}
                  </td>
                  <td className="px-3 py-2 text-xs text-text-2">
                    <span className="block whitespace-nowrap">
                      {call.callerNumber}
                    </span>
                    <span className="block whitespace-nowrap">
                      → {call.receiverNumber}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="block text-xs text-text">
                      {call.callOutcome ?? "—"}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {call.disposition ?? "—"}
                    </span>
                  </td>
                  <td className="max-w-[140px] px-3 py-2 text-xs text-text-2">
                    {call.followUpRequired
                      ? call.followUpAt
                        ? formatDate(call.followUpAt)
                        : "Required"
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <time
                        className="text-xs text-muted"
                        dateTime={call.startedAt}
                      >
                        {formatDate(call.startedAt)}
                      </time>
                      <Link
                        aria-label={`View details for ${customerName}`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-100 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-brand-700"
                        href={`/dashboard/calls/${call.id}`}
                      >
                        <ChevronRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                        />
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const title =
    view === "history"
      ? "Call history"
      : view === "new"
        ? "Log a call"
        : view === "detail"
          ? "Call details"
          : "Calls";
  const selectedCustomer = customers.find(
    (customer) => customer.id === customerId,
  );
  const activeCalls = calls.filter((call) =>
    activeCallStatuses.some((activeStatus) => activeStatus === call.status),
  );
  const canEditSelectedCall = Boolean(
    selectedCall &&
      (user.role === "supervisor" ||
        selectedCall.agent?.id === user.id ||
        selectedCall.customer?.assignedAgentId === user.id),
  );
  const selectedCallIsActive = Boolean(
    selectedCall &&
      activeCallStatuses.some((status) => status === selectedCall.status),
  );

  return (
    <DashboardShell
      isSigningOut={logoutPending}
      onSignOut={logout}
      user={user}
    >
      {view === "new" ? (
        <div className="mx-auto max-w-4xl">
          <div className="mb-4">
            <Link
              className="inline-flex h-10 items-center gap-1.5 font-sans text-[14px] font-medium text-text-2 transition hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              href="/dashboard/calls"
            >
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
              Back to calls
            </Link>
            <h1 className="mt-2 text-[27px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">
              Log a call
            </h1>
            <p className="mt-1 text-[13px] leading-[1.5] text-text-2">
              Manually add a call that already happened.
            </p>
          </div>
          <div className="mb-3 flex items-start gap-2.5 rounded-[14px] border border-status-busy-bg bg-status-busy-bg px-3 py-2.5 text-[13px] leading-[1.5] text-status-busy-text">
            <Info
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
            />
            <p>
              This form records an interaction that has already taken place. It
              does not place or connect a call.
            </p>
          </div>
          <form
            className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none"
            onSubmit={createCallLog}
          >
            {optionsError && (
              <p
                aria-live="polite"
                className="m-4 rounded-[10px] border border-border bg-surface-soft px-3 py-2.5 text-[13px] text-text"
                role="alert"
              >
                {optionsError}
              </p>
            )}
            {!customers.length && !optionsError && (
              <p className="mx-4 mt-4 text-xs text-muted">
                No active customers are available for call logging.
              </p>
            )}
            <section className="border-b border-border p-4 sm:p-5">
              <h2 className="font-display text-[16px] font-medium text-ink">
                Call details
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2">
                <label className={labelClass}>
                  Customer
                  <select
                    className={fieldClass}
                    onChange={(event) => {
                      setCustomerId(event.target.value);
                      setCustomerPhoneKind("primary");
                    }}
                    required
                    value={customerId}
                  >
                    <option value="">Select a customer</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.fullName} · {customer.primaryPhone}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset className="min-w-0">
                  <legend className={labelClass}>
                    Direction
                  </legend>
                  <div
                    aria-label="Direction"
                    className="mt-[7px] grid h-11 grid-cols-2 rounded-[10px] bg-surface-soft p-1"
                    role="group"
                  >
                    {callDirections.map((item) => (
                      <button
                        aria-pressed={direction === item}
                        className={`rounded-[10px] px-2 font-sans text-[14px] font-medium transition ${
                          direction === item
                            ? "border border-border bg-surface text-brand-900"
                            : "text-text-2 hover:text-ink"
                        }`}
                        key={item}
                        onClick={() => setDirection(item)}
                        type="button"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="min-w-0">
                  <legend className={labelClass}>
                    Customer phone used
                  </legend>
                  <div className="mt-2 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
                    <label className="inline-flex items-center gap-1.5 text-[9px] text-text-2">
                      <input
                        checked={customerPhoneKind === "primary"}
                        className="h-3 w-3 accent-brand-700"
                        disabled={!selectedCustomer}
                        name="customer-phone-used"
                        onChange={() => setCustomerPhoneKind("primary")}
                        type="radio"
                      />
                      Primary
                      {selectedCustomer
                        ? ` · ${selectedCustomer.primaryPhone}`
                        : ""}
                    </label>
                    {selectedCustomer?.alternatePhone && (
                      <label className="inline-flex items-center gap-1.5 text-[9px] text-text-2">
                        <input
                          checked={customerPhoneKind === "alternate"}
                          className="h-3 w-3 accent-brand-700"
                          name="customer-phone-used"
                          onChange={() => setCustomerPhoneKind("alternate")}
                          type="radio"
                        />
                        Alternate · {selectedCustomer.alternatePhone}
                      </label>
                    )}
                  </div>
                </fieldset>
                <div>
                  <PhoneNumberInput
                    compact
                    id="call-other-party-number"
                    label="Company / other party phone"
                    onChange={setOtherPartyNumber}
                    required
                    value={otherPartyNumber}
                  />
                </div>
                <label className={labelClass}>
                  Call status
                  <select
                    className={fieldClass}
                    onChange={(event) => {
                      const nextStatus = manualCallStatuses.find(
                        (item) => item === event.target.value,
                      );
                      if (!nextStatus) return;
                      setStatus(nextStatus);
                      setCallOutcome(
                        getCallOutcomeFromStatus(nextStatus) ?? "Other",
                      );
                    }}
                    value={status}
                  >
                    {manualCallStatuses.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label className={labelClass}>
                  Call start time
                  <input
                    className={fieldClass}
                    onChange={(event) => setStartedAt(event.target.value)}
                    required
                    type="datetime-local"
                    value={startedAt}
                  />
                </label>
                <label className={labelClass}>
                  Connected duration (seconds)
                  <input
                    className={fieldClass}
                    disabled={status !== "Completed"}
                    max={86400}
                    min={1}
                    onChange={(event) => setDurationSeconds(event.target.value)}
                    required={status === "Completed"}
                    type="number"
                    value={durationSeconds}
                  />
                  <span className="mt-1 block text-[9px] font-normal text-muted">
                    Required for completed calls only.
                  </span>
                </label>
                <label className={labelClass}>
                  Failure reason
                  <input
                    className={fieldClass}
                    disabled={status !== "Failed"}
                    maxLength={1000}
                    onChange={(event) => setFailureReason(event.target.value)}
                    placeholder="Only for failed calls"
                    required={status === "Failed"}
                    value={failureReason}
                  />
                </label>
                {user.role === "supervisor" && (
                  <label className={`${labelClass} sm:col-span-2`}>
                    Agent who handled the call
                    <select
                      className={fieldClass}
                      onChange={(event) => setAgentId(event.target.value)}
                      value={agentId}
                    >
                      <option value="">Not assigned</option>
                      {agents
                        .filter((agent) => agent.isActive)
                        .map((agent) => (
                          <option key={agent.id} value={agent.id}>
                            {agent.name} ({agent.email})
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              </div>
            </section>
            <section className="p-4 sm:p-5">
              <h2 className="font-display text-[16px] font-medium text-ink">
                Interaction
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2">
                <label className={labelClass}>
                  Call outcome
                  <select
                    className={fieldClass}
                    onChange={(event) => {
                      const nextOutcome = callOutcomes.find(
                        (item) => item === event.target.value,
                      );
                      if (nextOutcome) setCallOutcome(nextOutcome);
                    }}
                    value={callOutcome}
                  >
                    {callOutcomes.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={labelClass}>
                  Call disposition
                  <select
                    className={fieldClass}
                    onChange={(event) => {
                      const nextDisposition = callDispositions.find(
                        (item) => item === event.target.value,
                      );
                      setDisposition(nextDisposition ?? "");
                      if (nextDisposition === "Follow-up Required") {
                        setFollowUpRequired(true);
                      }
                    }}
                    value={disposition}
                  >
                    <option value="">Select a disposition</option>
                    {callDispositions.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Call subject
                  <input
                    className={fieldClass}
                    maxLength={500}
                    onChange={(event) => setCallRegarding(event.target.value)}
                    value={callRegarding}
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-text">
                    <input
                      checked={followUpRequired}
                      className="peer sr-only"
                      onChange={(event) => {
                        const required = event.target.checked;
                        setFollowUpRequired(required);
                        if (!required) {
                          setFollowUpAt("");
                          if (disposition === "Follow-up Required") {
                            setDisposition("");
                          }
                        }
                      }}
                      type="checkbox"
                    />
                    <span
                      aria-hidden="true"
                      className="relative h-4 w-7 rounded-full bg-border-input transition after:absolute after:left-0.5 after:top-0.5 after:h-3 after:w-3 after:rounded-full after:bg-white after:transition peer-checked:bg-brand-700 peer-checked:after:translate-x-3 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-700"
                    />
                    Follow-up required
                  </label>
                  {followUpRequired && (
                    <label className={`${labelClass} w-full sm:max-w-[50%]`}>
                      Follow-up date and time (optional)
                      <input
                        className={fieldClass}
                        onChange={(event) => setFollowUpAt(event.target.value)}
                        type="datetime-local"
                        value={followUpAt}
                      />
                    </label>
                  )}
                </div>
                <label className={labelClass}>
                  Customer feedback
                  <textarea
                    className="mt-1.5 block min-h-16 w-full rounded-[10px] border border-border-input bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                    maxLength={2000}
                    onChange={(event) => setCustomerFeedback(event.target.value)}
                    value={customerFeedback}
                  />
                </label>
                <label className={labelClass}>
                  Call notes
                  <textarea
                    className="mt-1.5 block min-h-16 w-full rounded-[10px] border border-border-input bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
                    maxLength={5000}
                    onChange={(event) => setNotes(event.target.value)}
                    value={notes}
                  />
                </label>
              </div>
            </section>
            <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3 sm:px-5">
              <button
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={saving}
                type="submit"
              >
                {saving ? "Saving call..." : "Save call log"}
              </button>
              <Link
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-border bg-surface px-[15px] font-sans text-[14px] font-medium text-text hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                href="/dashboard/calls"
              >
                Cancel
              </Link>
            </div>
          </form>
        </div>
      ) : view === "detail" ? (
        <div className="mx-auto max-w-6xl">
          <div className="mb-3">
            <Link
              className="inline-flex h-10 items-center gap-1.5 font-sans text-[14px] font-medium text-text-2 transition hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              href="/dashboard/calls"
            >
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
              Back to calls
            </Link>
          </div>
          {selectedCall && (
            <header className="mb-4">
              <h1 className="text-[27px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">
                {selectedCall.direction} call · {selectedCall.status}
              </h1>
              <p className="mt-1 text-[13px] leading-[1.5] text-text-2">
                {selectedCall.customer?.fullName ??
                  (selectedCall.direction === "Outgoing"
                    ? selectedCall.receiverNumber
                    : selectedCall.callerNumber)}{" "}
                · {formatDate(selectedCall.startedAt)}
              </p>
            </header>
          )}
          {loadError ? (
            <p
              aria-live="polite"
              className="rounded-[14px] border border-coral-soft bg-coral-soft p-4 text-[13px] text-status-missed-text"
              role="alert"
            >
              {loadError}
            </p>
          ) : detailLoading || !selectedCall ? (
            <p
              aria-live="polite"
              className="py-8 text-center text-[13px] text-muted"
              role="status"
            >
              Loading call details...
            </p>
          ) : (
            <div
              className={`grid items-start gap-4 ${
                canEditSelectedCall
                  ? "lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.95fr)]"
                  : ""
              }`}
            >
              <div className="min-w-0">
                <section className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
                  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
                    <div>
                      <h2 className="font-display text-[16px] font-medium text-ink">
                        Call summary
                      </h2>
                      <p className="mt-0.5 text-[13px] text-muted">
                        {selectedCall.source === "manual"
                          ? `Manual call log · logged by ${selectedCall.createdBy?.name ?? "System"}`
                          : "Provider record · logged automatically"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex h-6 items-center gap-1 rounded-[12px] px-2.5 text-xs font-medium ${directionClass(selectedCall.direction)}`}
                      >
                        {selectedCall.direction === "Outgoing" ? (
                          <ArrowUpRight
                            aria-hidden="true"
                            className="h-3 w-3"
                          />
                        ) : (
                          <ArrowDownLeft
                            aria-hidden="true"
                            className="h-3 w-3"
                          />
                        )}
                        {selectedCall.direction}
                      </span>
                      <span
                        className={`inline-flex h-6 items-center rounded-[12px] px-2.5 text-xs font-medium ${statusClass(selectedCall.status)}`}
                      >
                        {selectedCall.status}
                      </span>
                    </div>
                  </header>
                  <div className="p-4 sm:p-5">
                    <dl className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted">Customer</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {selectedCall.customer ? (
                        <Link
                          className="underline decoration-border underline-offset-4 hover:text-text-2"
                          href={`/dashboard/customers/${selectedCall.customer.id}`}
                        >
                          {selectedCall.customer.fullName}
                        </Link>
                      ) : (
                        selectedCall.direction === "Outgoing"
                          ? selectedCall.receiverNumber
                          : selectedCall.callerNumber
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Agent</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {selectedCall.agent?.name ?? "Not assigned"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Caller</dt>
                    <dd className="mt-0.5 break-all text-[13px] font-medium text-text">
                      {selectedCall.callerNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Receiver</dt>
                    <dd className="mt-0.5 break-all text-[13px] font-medium text-text">
                      {selectedCall.receiverNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">
                      Connected duration
                    </dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {formatDuration(getDisplayedDuration(selectedCall, now))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Record type</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {selectedCall.source === "manual"
                        ? "Manual call log"
                        : "Provider record"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Call outcome</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {selectedCall.callOutcome ?? "Not recorded"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Disposition</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {selectedCall.disposition ?? "Not recorded"}
                    </dd>
                  </div>
                  {selectedCall.followUpRequired && (
                    <div>
                      <dt className="text-xs text-muted">Follow-up</dt>
                      <dd className="mt-0.5 text-[13px] font-medium text-text">
                        Required
                        {selectedCall.followUpAt
                          ? ` · ${formatDate(selectedCall.followUpAt)}`
                          : ""}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-muted">Call start</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {formatDate(selectedCall.startedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Answered</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {formatDate(selectedCall.answeredAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Call end</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {formatDate(selectedCall.endedAt)}
                    </dd>
                  </div>
                  {selectedCall.missedAt && (
                    <div>
                      <dt className="text-xs text-muted">Missed</dt>
                      <dd className="mt-0.5 text-[13px] font-medium text-text">
                        {formatDate(selectedCall.missedAt)}
                      </dd>
                    </div>
                  )}
                  {selectedCall.rejectedAt && (
                    <div>
                      <dt className="text-xs text-muted">Rejected</dt>
                      <dd className="mt-0.5 text-[13px] font-medium text-text">
                        {formatDate(selectedCall.rejectedAt)}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-muted">Logged by</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-text">
                      {selectedCall.createdBy?.name ?? "System"}
                    </dd>
                  </div>
                    </dl>
                {selectedCall.failureReason && (
                  <div className="mt-5 rounded-[10px] border border-coral-soft bg-coral-soft p-3">
                    <p className="text-[13px] font-medium text-status-missed-text">
                      Failure reason
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-[13px] text-status-missed-text">
                      {selectedCall.failureReason}
                    </p>
                  </div>
                )}
                <div className="mt-4 border-t border-border pt-4">
                  <h3 className="font-display text-[16px] font-medium text-ink">
                    Call recording
                  </h3>
                  {selectedCall.recordings.length > 0 ? (
                    selectedCall.recordings.map((recording) => (
                      <CallRecordingPlayer
                        callId={selectedCall.id}
                        callDurationSeconds={selectedCall.durationSeconds}
                        key={recording.id}
                        recording={recording}
                      />
                    ))
                  ) : (
                    <CallRecordingPlayer
                      callId={selectedCall.id}
                      callDurationSeconds={selectedCall.durationSeconds}
                    />
                  )}
                </div>
                {selectedCall.notes && (
                  <div className="mt-5 border-t border-border pt-4">
                    <h3 className="font-display text-[16px] font-medium text-ink">Notes</h3>
                    <p className="mt-2 whitespace-pre-wrap text-[13px] leading-[1.5] text-text">
                      {selectedCall.notes}
                    </p>
                  </div>
                )}
                {selectedCall.customerFeedback && (
                  <div className="mt-5 border-t border-border pt-4">
                    <h3 className="font-display text-[16px] font-medium text-ink">Customer feedback</h3>
                    <p className="mt-2 whitespace-pre-wrap text-[13px] leading-[1.5] text-text">
                      {selectedCall.customerFeedback}
                    </p>
                  </div>
                )}
                  </div>
                </section>
              </div>
              {canEditSelectedCall && (
                <div className="min-w-0">
                  {selectedCallIsActive ? (
                    <p className="rounded-[14px] border border-border bg-surface px-4 py-3 text-xs leading-5 text-muted">
                      Call notes and disposition can be added after the call
                      ends.
                    </p>
                  ) : (
                    <CallInteractionEditor
                      call={selectedCall}
                      key={selectedCall.id}
                      onSaved={setSelectedCall}
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-6xl">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[27px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">
                {title}
              </h1>
                <p className="mt-1 text-[13px] leading-[1.5] text-text-2">
                {view === "overview"
                  ? "Active calls and your recent call activity."
                  : "Review and search your recent call activity."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {view === "overview" ? (
                <button
                  aria-controls="log-call-panel"
                  aria-expanded={logPanelOpen}
                  className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                  id="log-call-button"
                  onClick={() => setLogPanelOpen(true)}
                  type="button"
                >
                  <Plus aria-hidden="true" className="h-[18px] w-[18px]" />
                  Log a call
                </button>
              ) : (
                <Link
                  className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                  href="/dashboard/calls/new"
                >
                  <Plus aria-hidden="true" className="h-[18px] w-[18px]" />
                  Log a call
                </Link>
              )}
            </div>
          </div>

          {view === "overview" && (
            <>
              <section className="mb-4 overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
                <header className="flex items-center justify-between border-b border-border px-[22px] py-[18px]">
                  <h2 className="font-display text-[16px] font-medium text-ink">
                    Active calls
                  </h2>
                  <span className="text-xs text-muted">
                    {activeCalls.length} in progress
                  </span>
                </header>
                {activeCalls.length > 0 || listLoading ? (
                  <div className="px-4 py-3">
                  {renderCallList(
                    activeCalls,
                    "No active calls.",
                  )}
                  </div>
                ) : (
                  <div className="flex min-h-[90px] flex-col items-center justify-center py-4">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-soft text-muted">
                      <PhoneCall aria-hidden="true" className="h-3.5 w-3.5" />
                    </span>
                    <p className="mt-2 text-[13px] font-medium text-text-2">
                      No active calls.
                    </p>
                  </div>
                )}
              </section>
            </>
          )}

          <section className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
            <header className="border-b border-border px-[22px] py-[18px]">
              <h2 className="font-display text-[16px] font-medium text-ink">
                {view === "overview" ? "Recent calls" : "Call history"}
              </h2>
            </header>
            <form
              className={`grid grid-cols-1 gap-x-5 gap-y-[18px] border-b border-border p-5 sm:grid-cols-2 sm:px-[22px] ${
                view === "overview"
                  ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(140px,0.9fr)_minmax(140px,0.9fr)]"
                  : "lg:grid-cols-4"
              }`}
              onSubmit={applyFilters}
            >
              <div
                className={`block text-[13px] font-medium text-text ${
                  view === "overview" ? "" : "lg:col-span-2"
                }`}
              >
                <label htmlFor="call-search">Search calls</label>
                <span className="relative block">
                <button
                  aria-label="Apply search"
                  className="absolute left-2 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-brand-100 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-brand-700"
                  title="Apply search"
                  type="submit"
                >
                  <Search aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
                <input
                  className={`${fieldClass} pl-10`}
                  id="call-search"
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      search: event.target.value,
                    }))
                  }
                  placeholder="Customer, phone, subject, or note"
                  value={draftFilters.search}
                />
                </span>
              </div>
              <label className={labelClass}>
                Direction
                <select
                  className={fieldClass}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      direction: event.target.value,
                    }))
                  }
                  value={draftFilters.direction}
                >
                  <option value="">All directions</option>
                  {callDirections.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Status
                <select
                  className={fieldClass}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      status: event.target.value,
                    }))
                  }
                  value={draftFilters.status}
                >
                  <option value="">All statuses</option>
                  {callStatuses.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              {view === "history" && (
                <>
                  <label className={labelClass}>
                    Customer
                    <select
                      className={fieldClass}
                      onChange={(event) =>
                        setDraftFilters((current) => ({
                          ...current,
                          customerId: event.target.value,
                        }))
                      }
                      value={draftFilters.customerId}
                    >
                      <option value="">All customers</option>
                      {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                  {user.role === "supervisor" && (
                    <label className={labelClass}>
                      Agent
                      <select
                        className={fieldClass}
                        onChange={(event) =>
                          setDraftFilters((current) => ({
                            ...current,
                            agentId: event.target.value,
                          }))
                        }
                        value={draftFilters.agentId}
                      >
                        <option value="">All agents</option>
                        <option value="unassigned">Unassigned</option>
                        {agents.map((agent) => (
                          <option key={agent.id} value={agent.id}>
                            {agent.name}
                            {!agent.isActive ? " (inactive)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className={labelClass}>
                    From
                    <input
                      className={fieldClass}
                      onChange={(event) =>
                        setDraftFilters((current) => ({
                          ...current,
                          dateFrom: event.target.value,
                        }))
                      }
                      type="date"
                      value={draftFilters.dateFrom}
                    />
                  </label>
                  <label className={labelClass}>
                    To
                    <input
                      className={fieldClass}
                      onChange={(event) =>
                        setDraftFilters((current) => ({
                          ...current,
                          dateTo: event.target.value,
                        }))
                      }
                      type="date"
                      value={draftFilters.dateTo}
                    />
                  </label>
                </>
              )}
              {Object.values(draftFilters).some(Boolean) && (
                <div className="flex items-end sm:col-span-2 lg:col-span-full">
                  <button
                    aria-label="Reset filters"
                    className="inline-flex h-10 items-center justify-center rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium text-text-2 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                    onClick={resetFilters}
                    type="button"
                  >
                    Reset
                  </button>
                </div>
              )}
            </form>

            {optionsError && (
              <p className="mx-4 my-3 text-xs text-text-2">{optionsError}</p>
            )}
            {loadError && (
              <p
                aria-live="polite"
                className="mx-4 my-3 rounded-[10px] border border-coral-soft bg-coral-soft px-3 py-2.5 text-[13px] text-status-missed-text"
                role="alert"
              >
                {loadError}
              </p>
            )}
            {renderCallTable()}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5">
              <p className="text-xs text-text-2">
                Showing{" "}
                {pagination.totalCount === 0
                  ? "0–0"
                  : `${(pagination.page - 1) * pagination.limit + 1}–${Math.min(
                      pagination.page * pagination.limit,
                      pagination.totalCount,
                    )}`}{" "}
                of {pagination.totalCount} calls · {pagination.limit} per page
              </p>
              <div className="flex gap-2">
                <button
                  className="h-10 rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium text-text hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-45"
                  disabled={listLoading || pagination.page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                >
                  Previous
                </button>
                <button
                  className="h-10 rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium text-text hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-45"
                  disabled={
                    listLoading || pagination.page >= pagination.totalPages
                  }
                  onClick={() =>
                    setPage((current) =>
                      Math.min(pagination.totalPages, current + 1),
                    )
                  }
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {view === "overview" && logPanelOpen && (
        <aside
          aria-label="Log a call"
          className="fixed right-4 top-[82px] z-50 max-h-[calc(100vh-98px)] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-[14px] border border-border bg-surface p-5 shadow-[0_18px_40px_-18px_rgba(5,54,33,0.4)] sm:right-6 sm:p-6 lg:right-7"
          id="log-call-panel"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[16px] font-medium text-ink">
                Log a call
              </h2>
              <p className="mt-1 text-[13px] leading-5 text-muted">
                Manually add a call that already happened.
              </p>
            </div>
            <button
              aria-label="Close log call panel"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-border bg-surface text-muted transition-colors hover:bg-surface-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              onClick={() => {
                setLogPanelOpen(false);
                window.requestAnimationFrame(() =>
                  document.getElementById("log-call-button")?.focus(),
                );
              }}
              type="button"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-5">
            <CallLogForm
              onCancel={() => {
                setLogPanelOpen(false);
                window.requestAnimationFrame(() =>
                  document.getElementById("log-call-button")?.focus(),
                );
              }}
              onCreated={(callId) => {
                setLogPanelOpen(false);
                router.push(`/dashboard/calls/${callId}`);
              }}
              user={user}
            />
          </div>
        </aside>
      )}
    </DashboardShell>
  );
}

export default function CallManagementPage({
  view,
  initialCustomerId = "",
}: {
  view: CallView;
  initialCustomerId?: string;
}) {
  return (
    <DashboardSessionPage
      render={(user) => (
        <CallManagementContent
          initialCustomerId={initialCustomerId}
          user={user}
          view={view}
        />
      )}
    />
  );
}
