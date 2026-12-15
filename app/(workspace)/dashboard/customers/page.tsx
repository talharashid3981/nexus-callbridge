"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Archive, Plus, RotateCcw, Search, X } from "lucide-react";
import DashboardSessionPage, {
  type DashboardUser,
} from "../dashboard-session-page";
import DashboardShell from "../dashboard-shell";
import {
  loadActiveAgentOptions,
  type ActiveAgentOption,
} from "@/lib/customers/client";
import ClickToCallButton from "@/components/click-to-call-button";
import CustomerCreateForm from "@/components/customer-create-form";
import { useToastState } from "@/components/use-toast-state";

type CustomerStatus =
  | "New"
  | "Active"
  | "Inactive"
  | "Follow-up Required";

interface CustomerSummary {
  id: string;
  fullName: string;
  email: string;
  primaryPhone: string;
  alternatePhone: string;
  company: string;
  status: CustomerStatus;
  assignedAgent: { id: string; name: string; email: string } | null;
  isArchived: boolean;
  updatedAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

const fieldClass =
  "mt-[7px] h-11 w-full rounded-[10px] border border-border-input bg-surface px-[14px] text-[14px] text-ink outline-none transition focus:border-brand-700 focus:ring-4 focus:ring-brand-700/15";
const labelClass = "block text-[13px] font-medium text-text";

function customerInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function customerStatusTone(status: CustomerStatus) {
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

function CustomersContent({ user }: { user: DashboardUser }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [agents, setAgents] = useState<ActiveAgentOption[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [archive, setArchive] = useState("active");
  const [assignedAgentId, setAssignedAgentId] = useState("");
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    totalCount: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [, setError] = useToastState("error");
  const [, setMessage] = useToastState("success");
  const [refresh, setRefresh] = useState(0);
  const [pendingCustomerId, setPendingCustomerId] = useState("");
  const [logoutPending, setLogoutPending] = useState(false);
  const [addPanelOpen, setAddPanelOpen] = useState(false);

  useEffect(() => {
    if (!addPanelOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setAddPanelOpen(false);
      window.requestAnimationFrame(() => {
        document.getElementById("add-customer-button")?.focus();
      });
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [addPanelOpen]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCustomers() {
      setLoading(true);
      setLoadError("");
      const params = new URLSearchParams({
        search,
        archive,
        page: String(pagination.page),
        limit: "10",
      });
      if (status) params.set("status", status);
      if (user.role === "supervisor" && assignedAgentId) {
        params.set("assignedAgentId", assignedAgentId);
      }

      try {
        const response = await fetch(`/api/customers?${params}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result: {
          message?: string;
          customers?: CustomerSummary[];
          pagination?: Pagination;
        } = await response.json();
        if (!response.ok || !result.customers || !result.pagination) {
          throw new Error(result.message || "Could not load customers.");
        }
        setCustomers(result.customers);
        setPagination(result.pagination);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load customers.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadCustomers();
    return () => controller.abort();
  }, [
    archive,
    assignedAgentId,
    pagination.page,
    refresh,
    setLoadError,
    search,
    status,
    user.role,
  ]);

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
              : "Could not load agent options.",
          );
        }
      }
    }
    void loadAgents();
    return () => controller.abort();
  }, [setLoadError, user.role]);

  async function changeArchive(customer: CustomerSummary) {
    setPendingCustomerId(customer.id);
    setMessage("");
    setError("");
    try {
      const response = await fetch(
        `/api/customers/${encodeURIComponent(customer.id)}/${customer.isArchived ? "restore" : "archive"}`,
        {
          method: "PATCH",
          credentials: "same-origin",
        },
      );
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Could not update this customer.");
      }
      setMessage(result.message || "Customer updated.");
      setRefresh((value) => value + 1);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Could not update this customer.",
      );
    } finally {
      setPendingCustomerId("");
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

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPagination((current) => ({ ...current, page: 1 }));
    setSearch(searchInput.trim());
  }

  return (
    <DashboardShell
      isSigningOut={logoutPending}
      onSignOut={logout}
      user={user}
    >
      <div className="space-y-4">
        <section className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[27px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">
              Customers
            </h1>
            <p className="mt-1 text-[13px] leading-[1.5] text-text-2">
              {user.role === "supervisor"
                ? "Review customer records, assignments, and account status."
                : "Manage the customers assigned to you and call them from the browser phone."}
            </p>
          </div>
          <button
            aria-controls="add-customer-panel"
            aria-expanded={addPanelOpen}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            id="add-customer-button"
            onClick={() => {
              setAddPanelOpen(true);
              window.requestAnimationFrame(() =>
                document.getElementById("panel-customer-full-name")?.focus(),
              );
            }}
            type="button"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add customer
          </button>
        </section>

        <section className="rounded-[14px] border border-border bg-surface p-5 shadow-none sm:px-[22px] sm:py-5">
        <form
          className={`grid grid-cols-1 gap-x-5 gap-y-[18px] sm:grid-cols-2 ${
            user.role === "supervisor"
              ? "xl:grid-cols-[minmax(220px,1.65fr)_minmax(145px,1fr)_minmax(145px,1fr)_minmax(145px,1fr)_40px]"
              : "lg:grid-cols-[minmax(250px,1.65fr)_minmax(170px,1fr)_minmax(170px,1fr)_40px]"
          }`}
          onSubmit={submitSearch}
        >
          <label className={labelClass}>
            Search name, phone, email, or company
            <span className="relative block">
              <Search
                aria-hidden="true"
                className="absolute left-[14px] top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-muted"
              />
              <input
                className={`${fieldClass} pl-[41px]`}
                maxLength={100}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search customers"
                value={searchInput}
              />
            </span>
          </label>
          <label className={labelClass}>
            Customer status
            <select
              className={fieldClass}
              onChange={(event) => {
                setStatus(event.target.value);
                setPagination((current) => ({ ...current, page: 1 }));
              }}
              value={status}
            >
              <option value="">All statuses</option>
              <option>New</option>
              <option>Active</option>
              <option>Inactive</option>
              <option>Follow-up Required</option>
            </select>
          </label>
          <label className={labelClass}>
            Records
            <select
              className={fieldClass}
              onChange={(event) => {
                setArchive(event.target.value);
                setPagination((current) => ({ ...current, page: 1 }));
              }}
              value={archive}
            >
              <option value="active">Active customers</option>
              <option value="archived">Archived customers</option>
              {user.role === "supervisor" && (
                <option value="all">All customers</option>
              )}
            </select>
          </label>
          {user.role === "supervisor" && (
            <label className={labelClass}>
              Assigned agent
              <select
                className={fieldClass}
                onChange={(event) => {
                  setAssignedAgentId(event.target.value);
                  setPagination((current) => ({ ...current, page: 1 }));
                }}
                value={assignedAgentId}
              >
                <option value="">All agents</option>
                <option value="unassigned">Unassigned</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            aria-label="Search"
            className="mt-auto inline-flex h-10 w-10 items-center justify-center self-end rounded-[10px] border border-border bg-surface text-text-2 transition hover:bg-surface-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            type="submit"
            title="Search"
          >
            <Search aria-hidden="true" className="h-4 w-4" />
          </button>
        </form>

        {loadError && (
          <p
            aria-live="polite"
            className="mt-4 rounded-lg border border-border bg-surface-soft px-3 py-2.5 text-[13px] text-text"
            role="alert"
          >
            {loadError}
          </p>
        )}

        </section>

        <section className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead className="bg-table-header">
              <tr className="border-b border-border text-xs font-medium text-muted">
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-3 py-2.5 font-medium">Primary phone</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                {user.role === "supervisor" && (
                  <th className="px-3 py-2.5 font-medium">Assigned agent</th>
                )}
                <th className="px-3 py-2.5 font-medium">Updated</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td
                    className="px-4 py-10 text-center text-sm text-muted"
                    colSpan={user.role === "supervisor" ? 6 : 5}
                  >
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td
                    className="px-4 py-10 text-center text-sm text-muted"
                    colSpan={user.role === "supervisor" ? 6 : 5}
                  >
                    No customers match these filters.
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr
                    className="transition-colors hover:bg-surface-soft/40"
                    key={customer.id}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-100 text-[9px] font-semibold text-brand-900">
                          {customerInitials(customer.fullName || "Unnamed customer")}
                        </span>
                        <span className="min-w-0">
                          <Link
                            className="block truncate text-[13px] font-medium text-text hover:text-brand-700"
                            href={`/dashboard/customers/${customer.id}`}
                          >
                            {customer.fullName || "Unnamed customer"}
                          </Link>
                          <span className="mt-0.5 block max-w-[190px] truncate text-xs text-muted">
                            {customer.email || customer.company || "—"}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[13px] text-text">
                      {customer.primaryPhone}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full ${customerStatusTone(customer.status)} inline-flex h-6 items-center whitespace-nowrap rounded-[12px] px-2.5 text-xs font-medium`}
                      >
                        {customer.status}
                      </span>
                      {customer.isArchived && (
                        <span className="ml-1 inline-flex h-6 whitespace-nowrap items-center rounded-[12px] bg-status-offline-bg px-2.5 text-xs font-medium text-status-offline-text">
                          Archived
                        </span>
                      )}
                    </td>
                    {user.role === "supervisor" && (
                      <td className="px-3 py-2.5 text-[13px] text-text">
                        {customer.assignedAgent?.name ?? "Unassigned"}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">
                      {new Date(customer.updatedAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                      {user.role === "agent" && !customer.isArchived && (
                        <ClickToCallButton
                          customerId={customer.id}
                          disabled={pendingCustomerId === customer.id}
                          label="Call primary"
                        />
                      )}
                      {user.role === "agent" &&
                        customer.alternatePhone &&
                        !customer.isArchived && (
                          <ClickToCallButton
                            customerId={customer.id}
                            disabled={pendingCustomerId === customer.id}
                            label="Call other"
                            phoneKind="alternate"
                          />
                        )}
                      <button
                        aria-label={`${customer.isArchived ? "Restore" : "Archive"} ${customer.fullName || "customer"}`}
                        className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium text-text-2 transition hover:bg-surface-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-50"
                        disabled={pendingCustomerId === customer.id}
                        onClick={() => void changeArchive(customer)}
                        type="button"
                      >
                        {customer.isArchived ? (
                          <RotateCcw aria-hidden="true" className="h-3 w-3" />
                        ) : (
                          <Archive aria-hidden="true" className="h-3 w-3" />
                        )}
                        {pendingCustomerId === customer.id
                          ? "Saving..."
                          : customer.isArchived
                            ? "Restore"
                            : "Archive"}
                      </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5">
          <p className="text-xs text-text-2">
            {pagination.totalCount === 0
              ? "No customers to display"
              : `Showing ${(pagination.page - 1) * pagination.limit + 1}–${Math.min(pagination.page * pagination.limit, pagination.totalCount)} of ${pagination.totalCount} customers`}
          </p>
          <div className="flex gap-2">
            <button
              className="h-10 rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium text-text transition hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={loading || pagination.page <= 1}
              onClick={() =>
                setPagination((current) => ({
                  ...current,
                  page: Math.max(1, current.page - 1),
                }))
              }
              type="button"
            >
              Previous
            </button>
            <button
              className="h-10 rounded-[10px] border border-border px-[15px] font-sans text-[14px] font-medium text-text transition hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={loading || pagination.page >= pagination.totalPages}
              onClick={() =>
                setPagination((current) => ({
                  ...current,
                  page: Math.min(current.totalPages, current.page + 1),
                }))
              }
              type="button"
            >
              Next
            </button>
          </div>
        </div>
        </section>
      </div>

      {addPanelOpen && (
        <aside
          aria-label="Add customer"
          className="fixed right-4 top-[82px] z-50 max-h-[calc(100vh-98px)] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-[14px] border border-border bg-surface p-5 shadow-[0_18px_40px_-18px_rgba(5,54,33,0.4)] sm:right-6 sm:p-6 lg:right-7"
          id="add-customer-panel"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[16px] font-medium text-ink">
                Add customer
              </h2>
              <p className="mt-1 text-[13px] leading-5 text-muted">
                Add a customer record and validate their primary phone number.
              </p>
            </div>
            <button
              aria-label="Close add customer panel"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-border bg-surface text-muted transition-colors hover:bg-surface-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              onClick={() => {
                setAddPanelOpen(false);
                window.requestAnimationFrame(() =>
                  document.getElementById("add-customer-button")?.focus(),
                );
              }}
              type="button"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-5">
            <CustomerCreateForm
              onCancel={() => {
                setAddPanelOpen(false);
                window.requestAnimationFrame(() =>
                  document.getElementById("add-customer-button")?.focus(),
                );
              }}
              onCreated={(customerId) => {
                setAddPanelOpen(false);
                router.push(`/dashboard/customers/${customerId}`);
              }}
              user={user}
              variant="panel"
            />
          </div>
        </aside>
      )}
    </DashboardShell>
  );
}

export default function CustomersPage() {
  return (
    <DashboardSessionPage
      render={(user) => <CustomersContent user={user} />}
    />
  );
}
