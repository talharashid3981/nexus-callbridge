"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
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
import { useToastState } from "@/components/use-toast-state";

const fieldClass =
  "mt-1.5 block h-10 w-full rounded-[10px] border border-border-input bg-surface px-3 text-[12px] text-ink outline-none transition focus:border-brand-700 focus:ring-4 focus:ring-brand-700/15";
const statuses = ["New", "Active", "Inactive", "Follow-up Required"] as const;

function isCustomerStatus(
  value: string,
): value is (typeof statuses)[number] {
  return statuses.some((status) => status === value);
}

function NewCustomerContent({ user }: { user: DashboardUser }) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [primaryPhone, setPrimaryPhone] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [alternatePhoneError, setAlternatePhoneError] = useState("");
  const [company, setCompany] = useState("");
  const [address, setAddress] = useState("");
  const [status, setStatus] = useState<(typeof statuses)[number]>("New");
  const [assignedAgentId, setAssignedAgentId] = useState("");
  const [agents, setAgents] = useState<ActiveAgentOption[]>([]);
  const [phoneMessage, setPhoneMessage] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [, setMessage] = useToastState("success");
  const [, setError] = useToastState("error");
  const [checkingPhone, setCheckingPhone] = useState(false);
  const [pending, setPending] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);

  useEffect(() => {
    if (user.role !== "supervisor") return;
    const controller = new AbortController();
    async function loadAgents() {
      try {
        setAgents(await loadActiveAgentOptions(controller.signal));
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load active agents.",
          );
        }
      }
    }
    void loadAgents();
    return () => controller.abort();
  }, [setError, user.role]);

  async function checkPhone() {
    setPhoneMessage("");
    setPhoneError("");
    setCheckingPhone(true);
    try {
      const response = await fetch(
        `/api/customers/check-phone?phone=${encodeURIComponent(primaryPhone)}`,
        { cache: "no-store", credentials: "same-origin" },
      );
      const result: {
        message?: string;
        exists?: boolean;
        normalizedPhone?: string;
      } = await response.json();
      if (!response.ok || typeof result.exists !== "boolean") {
        throw new Error(result.message || "Could not validate this phone number.");
      }
      if (result.exists) {
        setPhoneError("An active customer already uses this phone number.");
      } else {
        setPhoneMessage(
          result.normalizedPhone
            ? `Number is valid and available: ${result.normalizedPhone}`
            : "Number is valid and available.",
        );
      }
    } catch (checkError) {
      setPhoneError(
        checkError instanceof Error
          ? checkError.message
          : "Could not validate this phone number.",
      );
    } finally {
      setCheckingPhone(false);
    }
  }

  async function createCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setPhoneMessage("");
    setPhoneError("");
    setAlternatePhoneError("");

    const normalizedPrimaryPhone = normalizePhoneNumber(primaryPhone);
    if (!normalizedPrimaryPhone) {
      setPhoneError("Enter a valid primary phone number.");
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
    setAlternatePhoneError("");
    setPending(true);
    try {
      const response = await fetch("/api/customers", {
        method: "POST",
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
          ...(user.role === "supervisor" && assignedAgentId
            ? { assignedAgentId }
            : {}),
        }),
      });
      const result: {
        message?: string;
        customer?: { id: string };
      } = await response.json();
      if (!response.ok || !result.customer) {
        throw new Error(result.message || "Could not create this customer.");
      }
      setMessage(result.message || "Customer created.");
      router.push(`/dashboard/customers/${result.customer.id}`);
    } catch (submitError) {
      const submitMessage =
        submitError instanceof Error
          ? submitError.message
          : "Could not create this customer.";
      if (submitMessage.toLowerCase().includes("alternate phone")) {
        setAlternatePhoneError(submitMessage);
      } else if (submitMessage.toLowerCase().includes("phone")) {
        setPhoneError(submitMessage);
      } else {
        setError(submitMessage);
      }
    } finally {
      setPending(false);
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
        <div>
          <Link
            className="inline-flex min-h-8 items-center gap-1.5 text-[11px] font-medium text-text-2 transition hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            href="/dashboard/customers"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Back to customers
          </Link>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[23px]">
              Add customer
            </h1>
            <p className="mt-1 text-[12px] leading-5 text-text-2">
              Add a customer record and validate their primary phone number.
            </p>
          </div>
        </div>

        <form
          className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-none"
          onSubmit={createCustomer}
        >
          <section className="p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-[11px] font-semibold text-text">
                Full name
                <input
                  autoComplete="name"
                  className={fieldClass}
                  maxLength={120}
                  onChange={(event) => setFullName(event.target.value)}
                  required
                  value={fullName}
                />
              </label>
              <label className="block text-[11px] font-semibold text-text">
                Email
                <input
                  autoComplete="email"
                  className={fieldClass}
                  onChange={(event) => setEmail(event.target.value)}
                  type="email"
                  value={email}
                />
              </label>
              <div>
                <PhoneNumberInput
                  compact
                  id="customer-primary-phone"
                  label="Primary phone"
                  onChange={(value) => {
                    setPrimaryPhone(value);
                    setPhoneMessage("");
                    setPhoneError("");
                  }}
                  required
                  value={primaryPhone}
                />
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="text-xs text-muted">
                    Choose a country and enter the local number.
                  </p>
                  <button
                    className="min-h-10 rounded-md border border-border bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-surface-soft disabled:opacity-50"
                    disabled={checkingPhone || !primaryPhone.trim()}
                    onClick={() => void checkPhone()}
                    type="button"
                  >
                    {checkingPhone ? "Checking..." : "Check number"}
                  </button>
                </div>
                {phoneMessage && (
                  <p aria-live="polite" className="mt-2 text-xs text-status-available-text">
                    {phoneMessage}
                  </p>
                )}
                {phoneError && (
                  <p
                    aria-live="polite"
                    className="mt-2 text-xs text-status-missed-text"
                    role="alert"
                  >
                    {phoneError}
                  </p>
                )}
              </div>
              <div>
                <PhoneNumberInput
                  compact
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
              <label className="block text-[11px] font-semibold text-text">
                Company
                <input
                  autoComplete="organization"
                  className={fieldClass}
                  maxLength={150}
                  onChange={(event) => setCompany(event.target.value)}
                  value={company}
                />
              </label>
              <label className="block text-[11px] font-semibold text-text">
                Customer status
                <select
                  className={fieldClass}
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
              <label className="block text-[11px] font-semibold text-text sm:col-span-2">
                Address
                <textarea
                  autoComplete="street-address"
                  className="mt-1.5 block min-h-20 w-full rounded-[10px] border border-border-input bg-surface px-3 py-2.5 text-[12px] text-ink outline-none transition focus:border-brand-700 focus:ring-4 focus:ring-brand-700/15"
                  maxLength={500}
                  onChange={(event) => setAddress(event.target.value)}
                  value={address}
                />
              </label>
              {user.role === "supervisor" && (
                <label className="block text-[11px] font-semibold text-text sm:col-span-2">
                  Assign to agent
                  <select
                    className={fieldClass}
                    onChange={(event) => setAssignedAgentId(event.target.value)}
                    value={assignedAgentId}
                  >
                    <option value="">Leave unassigned</option>
                    {agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name} ({agent.email})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap gap-2.5">
              <button
                className="inline-flex min-h-9 items-center justify-center rounded-[9px] border border-brand-900 bg-brand-900 px-4 text-[12px] font-semibold text-surface transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={pending}
                type="submit"
              >
                {pending ? "Saving customer..." : "Save customer"}
              </button>
              <Link
                className="inline-flex min-h-9 items-center justify-center rounded-[9px] border border-border bg-surface px-4 text-[12px] font-semibold text-text transition hover:bg-surface-soft"
                href="/dashboard/customers"
              >
                Cancel
              </Link>
            </div>
            <p className="ml-auto text-[10px] text-muted">
              Check number validates the phone with its country code.
            </p>
          </div>
        </form>
      </div>
    </DashboardShell>
  );
}

export default function NewCustomerPage() {
  return (
    <DashboardSessionPage
      render={(user) => <NewCustomerContent user={user} />}
    />
  );
}
