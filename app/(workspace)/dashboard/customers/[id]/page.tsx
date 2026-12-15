"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight } from "lucide-react";
import CallRecordingPlayer from "@/components/call-recording-player";
import DashboardSessionPage, {
  type DashboardUser,
} from "../../dashboard-session-page";
import DashboardShell from "../../dashboard-shell";
import {
  loadActiveAgentOptions,
  type ActiveAgentOption,
} from "@/lib/customers/client";
import { normalizePhoneNumber } from "@/lib/phone/normalize";
import PhoneNumberInput from "@/components/phone-number-input";
import ClickToCallButton from "@/components/click-to-call-button";
import { useRealtime } from "@/components/realtime-provider";
import { useToastState } from "@/components/use-toast-state";
import type { CallDisposition, CallOutcome } from "@/lib/calls/constants";
import type { CallRecordingStatus } from "@/models/CallRecording";

type CustomerStatus =
  | "New"
  | "Active"
  | "Inactive"
  | "Follow-up Required";

interface CustomerProfile {
  id: string;
  fullName: string;
  email: string;
  primaryPhone: string;
  alternatePhone: string;
  company: string;
  address: string;
  status: CustomerStatus;
  assignedAgent: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  } | null;
  createdBy: string;
  creationSource: "manual" | "inbound";
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CustomerCall {
  id: string;
  source: "manual" | "provider";
  agent: { id: string; name: string; email: string } | null;
  direction: "Incoming" | "Outgoing";
  callerNumber: string;
  receiverNumber: string;
  status: string;
  durationSeconds: number;
  startedAt: string;
  endedAt: string | null;
  recordings: {
    id: string;
    status: CallRecordingStatus;
    durationSeconds: number | null;
    startedAt: string | null;
    completedAt: string | null;
    retentionPolicy: "indefinite";
  }[];
  notes: string;
  callRegarding: string;
  callOutcome: CallOutcome | null;
  disposition: CallDisposition | null;
  followUpRequired: boolean;
  followUpAt: string | null;
  customerFeedback: string;
}

interface CustomerNote {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

const fieldClass =
  "mt-[7px] block h-11 w-full rounded-[10px] border border-border-input bg-surface px-[14px] text-[14px] text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15";
const labelClass = "block text-[13px] font-medium text-text";
const statuses = ["New", "Active", "Inactive", "Follow-up Required"] as const;

function customerInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function customerStatusTone(status: CustomerStatus, isArchived: boolean) {
  if (isArchived) {
    return "bg-status-offline-bg text-status-offline-text before:bg-status-offline-dot";
  }
  if (status === "Active") {
    return "bg-status-available-bg text-status-available-text before:bg-status-available-dot";
  }
  if (status === "Follow-up Required") {
    return "bg-status-busy-bg text-status-busy-text before:bg-status-busy-dot";
  }
  if (status === "New") {
    return "bg-status-on-call-bg text-status-on-call-text before:bg-status-on-call-dot";
  }
  return "bg-status-offline-bg text-status-offline-text before:bg-status-offline-dot";
}

function isCustomerStatus(value: string): value is CustomerStatus {
  return statuses.some((status) => status === value);
}

function CustomerProfileContent({ user }: { user: DashboardUser }) {
  const { updates } = useRealtime();
  const router = useRouter();
  const pathname = usePathname();
  const customerId = pathname.split("/").filter(Boolean).at(-1) ?? "";
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [loadedCustomerId, setLoadedCustomerId] = useState("");
  const [agents, setAgents] = useState<ActiveAgentOption[]>([]);
  const [calls, setCalls] = useState<CustomerCall[]>([]);
  const [callRefresh, setCallRefresh] = useState(0);
  const [notes, setNotes] = useState<CustomerNote[]>([]);
  const [notesLoadedCustomerId, setNotesLoadedCustomerId] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [notesLoading, setNotesLoading] = useState(true);
  const [notePending, setNotePending] = useState(false);
  const [notesLoadError, setNotesLoadError] = useState("");
  const [, setNotesError] = useToastState("error");
  const [, setNotesMessage] = useToastState("success");
  const [callPagination, setCallPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    totalCount: 0,
    totalPages: 1,
  });
  const [callPage, setCallPage] = useState(1);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [primaryPhone, setPrimaryPhone] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [primaryPhoneError, setPrimaryPhoneError] = useState("");
  const [alternatePhoneError, setAlternatePhoneError] = useState("");
  const [company, setCompany] = useState("");
  const [address, setAddress] = useState("");
  const [status, setStatus] = useState<CustomerStatus>("New");
  const [assignedAgentId, setAssignedAgentId] = useState("");
  const [loadError, setLoadError] = useState("");
  const [, setError] = useToastState("error");
  const [, setMessage] = useToastState("success");
  const [callError, setCallError] = useState("");
  const [loading, setLoading] = useState(true);
  const [callsLoading, setCallsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCustomer() {
      setLoading(true);
      setLoadError("");
      try {
        const response = await fetch(
          `/api/customers/${encodeURIComponent(customerId)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        const result: {
          message?: string;
          customer?: CustomerProfile;
        } = await response.json();
        if (!response.ok || !result.customer) {
          throw new Error(result.message || "Could not load this customer.");
        }
        setCustomer(result.customer);
        setLoadedCustomerId(customerId);
        setFullName(result.customer.fullName);
        setEmail(result.customer.email);
        setPrimaryPhone(result.customer.primaryPhone);
        setAlternatePhone(result.customer.alternatePhone);
        setCompany(result.customer.company);
        setAddress(result.customer.address);
        setStatus(result.customer.status);
        setAssignedAgentId(result.customer.assignedAgent?.id ?? "");
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load this customer.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadCustomer();
    return () => controller.abort();
  }, [customerId, refresh, setLoadError]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCalls() {
      setCallsLoading(true);
      setCallError("");
      try {
        const params = new URLSearchParams({
          page: String(callPage),
          limit: "10",
        });
        const response = await fetch(
          `/api/customers/${encodeURIComponent(customerId)}/calls?${params}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        const result: {
          message?: string;
          calls?: CustomerCall[];
          pagination?: Pagination;
        } = await response.json();
        if (!response.ok || !result.calls || !result.pagination) {
          throw new Error(result.message || "Could not load call history.");
        }
        setCalls(result.calls);
        setCallPagination(result.pagination);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setCallError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load call history.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setCallsLoading(false);
      }
    }
    void loadCalls();
    return () => controller.abort();
  }, [callPage, callRefresh, customerId, setCallError]);

  useEffect(() => {
    if (!updates) return;
    const refreshCalls = () => setCallRefresh((refresh) => refresh + 1);
    updates.on("poll", refreshCalls);
    return () => {
      updates.off("poll", refreshCalls);
    };
  }, [updates]);

  useEffect(() => {
    if (user.role !== "supervisor") return;
    const controller = new AbortController();
    async function loadAgents() {
      try {
        setAgents(await loadActiveAgentOptions(controller.signal));
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load active agents.",
          );
        }
      }
    }
    void loadAgents();
    return () => controller.abort();
  }, [setLoadError, user.role]);

  const currentCustomer =
    loadedCustomerId === customerId ? customer : null;
  const currentNotes =
    notesLoadedCustomerId === customerId ? notes : [];

  useEffect(() => {
    const controller = new AbortController();
    async function loadNotes() {
      setNotesLoading(true);
      setNotesLoadError("");
      try {
        const response = await fetch(
          `/api/customers/${encodeURIComponent(customerId)}/notes?page=1&limit=50`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        const result: { message?: string; notes?: CustomerNote[] } =
          await response.json();
        if (!response.ok || !result.notes) {
          throw new Error(result.message || "Could not load interaction notes.");
        }
        setNotes(result.notes);
        setNotesLoadedCustomerId(customerId);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setNotesLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load interaction notes.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setNotesLoading(false);
      }
    }
    void loadNotes();
    return () => controller.abort();
  }, [customerId, setNotesLoadError]);

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentCustomer) return;
    setError("");
    setMessage("");
    setPrimaryPhoneError("");
    setAlternatePhoneError("");
    const normalizedPrimaryPhone = normalizePhoneNumber(primaryPhone);
    if (!normalizedPrimaryPhone) {
      setPrimaryPhoneError("Enter a valid primary phone number.");
      return;
    }
    const normalizedAlternatePhone = alternatePhone.trim()
      ? normalizePhoneNumber(alternatePhone)
      : "";
    if (alternatePhone.trim() && !normalizedAlternatePhone) {
      setAlternatePhoneError("Enter a valid alternate phone number.");
      return;
    }
    if (
      normalizedAlternatePhone &&
      normalizedAlternatePhone === normalizedPrimaryPhone
    ) {
      setAlternatePhoneError(
        "Alternate phone must differ from the primary phone.",
      );
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(
        `/api/customers/${encodeURIComponent(customerId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            fullName,
            email,
            primaryPhone: normalizedPrimaryPhone,
            alternatePhone: normalizedAlternatePhone,
            company,
            address,
            status,
            ...(user.role === "supervisor"
              ? { assignedAgentId: assignedAgentId || null }
              : {}),
          }),
        },
      );
      const result: {
        message?: string;
        customer?: CustomerProfile;
      } = await response.json();
      if (!response.ok || !result.customer) {
        throw new Error(result.message || "Could not save this customer.");
      }
      setCustomer(result.customer);
      setLoadedCustomerId(customerId);
      setAssignedAgentId(result.customer.assignedAgent?.id ?? "");
      setMessage(result.message || "Customer updated.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save this customer.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeArchive() {
    if (!currentCustomer) return;
    setArchiving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/customers/${encodeURIComponent(customerId)}/${currentCustomer.isArchived ? "restore" : "archive"}`,
        { method: "PATCH", credentials: "same-origin" },
      );
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Could not update archive status.");
      }
      setMessage(result.message || "Customer updated.");
      setRefresh((value) => value + 1);
    } catch (archiveError) {
      setError(
        archiveError instanceof Error
          ? archiveError.message
          : "Could not update archive status.",
      );
    } finally {
      setArchiving(false);
    }
  }

  async function addInteractionNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotePending(true);
    setNotesError("");
    setNotesMessage("");
    try {
      const response = await fetch(
        `/api/customers/${encodeURIComponent(customerId)}/notes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ body: noteBody }),
        },
      );
      const result: {
        message?: string;
        note?: CustomerNote;
      } = await response.json();
      if (!response.ok || !result.note) {
        throw new Error(result.message || "Could not add this note.");
      }
      const savedNote = result.note;
      setNotes((current) => [savedNote, ...current].slice(0, 50));
      setNotesLoadedCustomerId(customerId);
      setNoteBody("");
      setNotesMessage(result.message || "Interaction note added.");
    } catch (noteError) {
      setNotesError(
        noteError instanceof Error
          ? noteError.message
          : "Could not add this note.",
      );
    } finally {
      setNotePending(false);
    }
  }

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
        logoutError instanceof Error ? logoutError.message : "Could not sign out.",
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
      <div className="space-y-4">
        <Link
          className="inline-flex h-10 items-center gap-1.5 font-sans text-[14px] font-medium text-text-2 transition hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          href="/dashboard/customers"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to customers
        </Link>

        {currentCustomer && (
          <section className="flex flex-col gap-4 rounded-[14px] border border-border bg-surface p-4 shadow-none sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 text-[13px] font-medium text-brand-900">
                {customerInitials(currentCustomer.fullName || "Customer")}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-[27px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">
                    {currentCustomer.fullName || "Customer details"}
                  </h1>
                  <span
                    className={`before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full ${customerStatusTone(currentCustomer.status, currentCustomer.isArchived)} inline-flex h-6 items-center whitespace-nowrap rounded-[12px] px-2.5 text-xs font-medium`}
                  >
                    {currentCustomer.isArchived
                      ? "Archived"
                      : currentCustomer.status}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-muted">
                  {currentCustomer.assignedAgent
                    ? `Assigned to ${currentCustomer.assignedAgent.name}`
                    : "Unassigned"}{" "}
                  · Updated {new Date(currentCustomer.updatedAt).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 sm:justify-end">
              {user.role === "agent" && !currentCustomer.isArchived && (
                <>
                  <ClickToCallButton
                    customerId={currentCustomer.id}
                    label="Call primary"
                  />
                  {currentCustomer.alternatePhone && (
                    <ClickToCallButton
                      customerId={currentCustomer.id}
                      label="Call alternate"
                      phoneKind="alternate"
                    />
                  )}
                </>
              )}
              <button
                className="inline-flex h-10 items-center rounded-[10px] border border-border bg-surface px-[15px] font-sans text-[14px] font-medium text-text transition hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-50"
                disabled={archiving}
                onClick={() => void changeArchive()}
                type="button"
              >
                {archiving
                  ? "Saving..."
                  : currentCustomer.isArchived
                    ? "Restore customer"
                    : "Archive"}
              </button>
            </div>
          </section>
        )}

        {loadError && (
          <p
            aria-live="polite"
            className="rounded-[10px] border border-border bg-surface-soft px-3 py-2.5 text-[13px] text-text"
            role="alert"
          >
            {loadError}
          </p>
        )}

        {loading && !currentCustomer ? (
          <div
            aria-label="Loading customer"
            className="rounded-[14px] border border-border bg-surface p-8 text-center text-[13px] text-muted"
            role="status"
          >
            Loading customer...
          </div>
        ) : currentCustomer ? (
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.9fr)]">
            <div className="min-w-0 space-y-4">
            <form
              className="rounded-[14px] border border-border bg-surface p-4 shadow-none sm:p-5"
              onSubmit={saveCustomer}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[16px] font-medium text-ink">
                    Customer information
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Created {new Date(currentCustomer.createdAt).toLocaleString()} ·{" "}
                    {currentCustomer.creationSource} record
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  Full name
                  <input
                    autoComplete="name"
                    className={fieldClass}
                    disabled={currentCustomer.isArchived}
                    maxLength={120}
                    onChange={(event) => setFullName(event.target.value)}
                    required
                    value={fullName}
                  />
                </label>
                <label className={labelClass}>
                  Email
                  <input
                    autoComplete="email"
                    className={fieldClass}
                    disabled={currentCustomer.isArchived}
                    onChange={(event) => setEmail(event.target.value)}
                    type="email"
                    value={email}
                  />
                </label>
                <div>
                  <PhoneNumberInput
                    compact
                    disabled={currentCustomer.isArchived}
                    id="customer-primary-phone"
                    label="Primary phone"
                    onChange={(value) => {
                      setPrimaryPhone(value);
                      setPrimaryPhoneError("");
                    }}
                    required
                    value={primaryPhone}
                  />
                  {primaryPhoneError && (
                    <p
                      aria-live="polite"
                      className="mt-2 text-xs text-status-missed-text"
                      role="alert"
                    >
                      {primaryPhoneError}
                    </p>
                  )}
                </div>
                <div>
                  <PhoneNumberInput
                    compact
                    disabled={currentCustomer.isArchived}
                    id="customer-alternate-phone"
                    label="Alternate phone"
                    onChange={(value) => {
                      setAlternatePhone(value);
                      setAlternatePhoneError("");
                    }}
                    value={alternatePhone}
                  />
                  {alternatePhoneError && (
                    <p
                      aria-live="polite"
                      className="mt-2 text-xs text-status-missed-text"
                      role="alert"
                    >
                      {alternatePhoneError}
                    </p>
                  )}
                </div>
                <label className={labelClass}>
                  Company
                  <input
                    autoComplete="organization"
                    className={fieldClass}
                    disabled={currentCustomer.isArchived}
                    maxLength={150}
                    onChange={(event) => setCompany(event.target.value)}
                    value={company}
                  />
                </label>
                <label className={labelClass}>
                  Customer status
                  <select
                    className={fieldClass}
                    disabled={currentCustomer.isArchived}
                    onChange={(event) => {
                      if (isCustomerStatus(event.target.value)) {
                        setStatus(event.target.value);
                      }
                    }}
                    value={status}
                  >
                    {statuses.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Address
                  <textarea
                    autoComplete="street-address"
                    className="mt-[7px] block min-h-20 w-full rounded-[10px] border border-border-input bg-surface px-[14px] py-2.5 text-[14px] text-ink outline-none transition focus:border-brand-700 focus:ring-4 focus:ring-brand-700/15 disabled:bg-surface-soft"
                    disabled={currentCustomer.isArchived}
                    maxLength={500}
                    onChange={(event) => setAddress(event.target.value)}
                    value={address}
                  />
                </label>
                {user.role === "supervisor" && (
                  <label className={`${labelClass} sm:col-span-2`}>
                    Assigned agent
                    <select
                      className={fieldClass}
                      disabled={currentCustomer.isArchived}
                      onChange={(event) => setAssignedAgentId(event.target.value)}
                      value={assignedAgentId}
                    >
                      <option value="">Unassigned</option>
                      {currentCustomer.assignedAgent &&
                        !agents.some(
                          (agent) =>
                            agent.id === currentCustomer.assignedAgent?.id,
                        ) && (
                          <option value={currentCustomer.assignedAgent.id}>
                            {currentCustomer.assignedAgent.name} (inactive)
                          </option>
                        )}
                      {agents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.name} ({agent.email})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {user.role === "supervisor" && currentCustomer.assignedAgent && (
                <p className="mt-4 text-xs text-muted">
                  Assigned to {currentCustomer.assignedAgent.name} (
                  {currentCustomer.assignedAgent.email})
                  {!currentCustomer.assignedAgent.isActive &&
                    " · This agent account is inactive"}
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
                <button
                  className="inline-flex h-10 items-center justify-center rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
                  disabled={saving || currentCustomer.isArchived}
                  type="submit"
                >
                  {saving ? "Saving..." : "Save customer"}
                </button>
                <span className="text-xs text-muted">
                  Last updated {new Date(currentCustomer.updatedAt).toLocaleString()}
                </span>
              </div>
            </form>

            <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[16px] font-medium text-ink">
                    Call and interaction history
                  </h2>
                  <p className="mt-1 text-[13px] text-muted">
                    Review call outcomes and recordings, or log an interaction
                    that happened outside the browser phone.
                  </p>
                </div>
              </div>

              {callError && (
                <p
                  aria-live="polite"
                  className="mt-4 rounded-[10px] border border-border bg-surface-soft px-3 py-2.5 text-[13px] text-text"
                  role="alert"
                >
                  {callError}
                </p>
              )}
              <div className="mt-5 divide-y divide-border-subtle">
                {callsLoading ? (
                  <p
                    aria-live="polite"
                    className="py-6 text-center text-[13px] text-muted"
                    role="status"
                  >
                    Loading call history...
                  </p>
                ) : calls.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-muted">
                    No call records yet. Log a call to add it to this history.
                  </p>
                ) : (
                  calls.map((call) => (
                    <article className="py-4 first:pt-0 last:pb-0" key={call.id}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2">
                          <span
                            aria-hidden="true"
                            className={`grid h-6 w-6 shrink-0 place-items-center rounded-[6px] ${
                              call.direction === "Outgoing"
                                ? "bg-status-outgoing-bg text-status-outgoing-text"
                                : "bg-status-on-call-bg text-status-on-call-text"
                            }`}
                          >
                            {call.direction === "Outgoing" ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-ink">
                              {call.direction} call · {call.status}
                            </p>
                            <p className="mt-1 text-xs text-muted">
                              {call.callRegarding || "No call subject"} · Agent:{" "}
                              {call.agent?.name ?? "Not assigned"} ·{" "}
                              {Math.floor(call.durationSeconds / 60)}m{" "}
                              {call.durationSeconds % 60}s
                            </p>
                            <p className="mt-1 text-xs text-muted">
                              {`${call.callerNumber} → ${call.receiverNumber}`}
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
                                Follow-up
                                {call.followUpAt
                                  ? ` · ${new Date(call.followUpAt).toLocaleString()}`
                                  : " required"}
                              </span>
                            )}
                            </div>
                            {call.notes && (
                            <p className="mt-2 whitespace-pre-wrap text-[13px] text-text">
                              {call.notes}
                            </p>
                            )}
                            {call.customerFeedback && (
                            <p className="mt-2 whitespace-pre-wrap text-[13px] text-text">
                              <span className="font-medium">
                                Customer feedback:{" "}
                              </span>
                              {call.customerFeedback}
                            </p>
                            )}
                          </div>
                        </div>
                        <time
                          className="text-xs text-muted"
                          dateTime={call.startedAt}
                        >
                          {new Date(call.startedAt).toLocaleString()}
                        </time>
                      </div>
                      {call.recordings.length > 0 ? (
                        call.recordings.map((recording) => (
                          <CallRecordingPlayer
                            callId={call.id}
                            callDurationSeconds={call.durationSeconds}
                            key={recording.id}
                            recording={recording}
                          />
                        ))
                      ) : (
                        <CallRecordingPlayer
                          callId={call.id}
                          callDurationSeconds={call.durationSeconds}
                        />
                      )}
                      <Link
                        className="mt-2 inline-flex font-sans text-[14px] font-medium text-text underline decoration-border underline-offset-4 hover:text-ink"
                        href={`/dashboard/calls/${call.id}`}
                      >
                        View call details
                      </Link>
                    </article>
                  ))
                )}
              </div>
              {callPagination.totalCount > 0 && (
                <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                  <p className="text-xs text-muted">
                    Page {callPagination.page} of {callPagination.totalPages} ·{" "}
                    {callPagination.totalCount} calls
                  </p>
                  <div className="flex gap-2">
                    <button
                      className="h-10 rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-45"
                      disabled={callsLoading || callPagination.page <= 1}
                      onClick={() =>
                        setCallPage((page) => Math.max(1, page - 1))
                      }
                      type="button"
                    >
                      Previous
                    </button>
                    <button
                      className="h-10 rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-45"
                      disabled={
                        callsLoading ||
                        callPagination.page >= callPagination.totalPages
                      }
                      onClick={() =>
                        setCallPage((page) =>
                          Math.min(callPagination.totalPages, page + 1),
                        )
                      }
                      type="button"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>

            </div>
            <section className="rounded-[14px] border border-border bg-surface p-4 shadow-none sm:p-5">
              <div>
                <h2 className="font-display text-[16px] font-medium text-ink">
                  Interaction notes
                </h2>
                <p className="mt-1 text-[13px] text-muted">
                  Add context from conversations with this customer.
                </p>
              </div>
              <form className="mt-4 space-y-3" onSubmit={addInteractionNote}>
                <label
                  className="block text-[13px] font-medium text-text"
                  htmlFor="customer-interaction-note"
                >
                  Note
                  <textarea
                    className="mt-[7px] block min-h-24 w-full rounded-[10px] border border-border-input bg-surface px-[14px] py-2.5 text-[14px] text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15 disabled:bg-surface-soft"
                    disabled={currentCustomer.isArchived || notePending}
                    id="customer-interaction-note"
                    maxLength={5000}
                    onChange={(event) => setNoteBody(event.target.value)}
                    required
                    value={noteBody}
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-muted">
                    Notes are visible to the supervisor and assigned agent.
                  </p>
                  <button
                    className="inline-flex h-10 items-center justify-center rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
                    disabled={
                      currentCustomer.isArchived ||
                      notePending ||
                      !noteBody.trim()
                    }
                    type="submit"
                  >
                    {notePending ? "Adding..." : "Add note"}
                  </button>
                </div>
              </form>
              {notesLoadError && (
                <p
                  aria-live="polite"
                  className="mt-4 rounded-[10px] border border-border bg-surface-soft px-3 py-2.5 text-[13px] text-text"
                  role="alert"
                >
                  {notesLoadError}
                </p>
              )}
              <ol className="mt-5 divide-y divide-border-subtle">
                {notesLoading ? (
                  <li
                    aria-live="polite"
                    className="py-6 text-center text-[13px] text-muted"
                    role="status"
                  >
                    Loading notes...
                  </li>
                ) : currentNotes.length === 0 ? (
                  <li className="py-6 text-center text-[13px] text-muted">
                    No interaction notes yet.
                  </li>
                ) : (
                  currentNotes.map((note) => (
                    <li className="py-4 first:pt-0 last:pb-0" key={note.id}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <p className="whitespace-pre-wrap text-[13px] text-ink">
                          {note.body}
                        </p>
                        <time
                          className="shrink-0 text-xs text-muted"
                          dateTime={note.createdAt}
                        >
                          {new Date(note.createdAt).toLocaleString()}
                        </time>
                      </div>
                      <p className="mt-2 text-xs text-muted">
                        Added by {note.authorName}
                      </p>
                    </li>
                  ))
                )}
              </ol>
            </section>
          </div>
        ) : null}
      </div>
    </DashboardShell>
  );
}

export default function CustomerDetailsPage() {
  return (
    <DashboardSessionPage
      render={(user) => <CustomerProfileContent user={user} />}
    />
  );
}
