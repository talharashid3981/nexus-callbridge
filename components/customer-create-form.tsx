"use client";

import { FormEvent, useEffect, useState } from "react";
import PhoneNumberInput from "@/components/phone-number-input";
import { useToastState } from "@/components/use-toast-state";
import {
  loadActiveAgentOptions,
  type ActiveAgentOption,
} from "@/lib/customers/client";
import { normalizePhoneNumber } from "@/lib/phone/normalize";
import type { DashboardUser } from "@/app/(workspace)/dashboard/dashboard-session-page";

const statuses = ["New", "Active", "Inactive", "Follow-up Required"] as const;

const fieldClass =
  "mt-[7px] block h-11 w-full rounded-[10px] border border-border-input bg-surface px-[14px] text-[14px] text-ink outline-none transition focus:border-brand-700 focus:ring-4 focus:ring-brand-700/15";
const labelClass = "block text-[13px] font-medium text-text";

function isCustomerStatus(
  value: string,
): value is (typeof statuses)[number] {
  return statuses.some((status) => status === value);
}

export default function CustomerCreateForm({
  user,
  onCreated,
  onCancel,
  variant = "page",
}: {
  user: DashboardUser;
  onCreated: (customerId: string) => void;
  onCancel: () => void;
  variant?: "page" | "panel";
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [primaryPhone, setPrimaryPhone] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [alternatePhoneError, setAlternatePhoneError] = useState("");
  const [company, setCompany] = useState("");
  const [address, setAddress] = useState("");
  const [status, setStatus] =
    useState<(typeof statuses)[number]>("New");
  const [assignedAgentId, setAssignedAgentId] = useState("");
  const [agents, setAgents] = useState<ActiveAgentOption[]>([]);
  const [phoneMessage, setPhoneMessage] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [, setMessage] = useToastState("success");
  const [, setError] = useToastState("error");
  const [checkingPhone, setCheckingPhone] = useState(false);
  const [pending, setPending] = useState(false);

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
        throw new Error(
          result.message || "Could not validate this phone number.",
        );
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
      onCreated(result.customer.id);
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

  const isPanel = variant === "panel";

  return (
    <form
      className={isPanel ? "space-y-4" : "overflow-hidden rounded-[14px] border border-border bg-surface shadow-none"}
      onSubmit={createCustomer}
    >
      <section className={isPanel ? "" : "p-4 sm:p-5"}>
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <label className={labelClass}>
            Full name
            <input
              autoComplete="name"
              className={fieldClass}
              id={`${variant}-customer-full-name`}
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
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              value={email}
            />
          </label>
          <div>
            <PhoneNumberInput
              compact
              id={`${variant}-customer-primary-phone`}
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
                className="h-10 rounded-[10px] border border-border bg-surface px-[15px] font-sans text-[14px] font-medium text-ink hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:opacity-50"
                disabled={checkingPhone || !primaryPhone.trim()}
                onClick={() => void checkPhone()}
                type="button"
              >
                {checkingPhone ? "Checking..." : "Check number"}
              </button>
            </div>
            {phoneMessage && (
              <p
                aria-live="polite"
                className="mt-2 text-xs text-status-available-text"
              >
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
              id={`${variant}-customer-alternate-phone`}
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
              maxLength={150}
              onChange={(event) => setCompany(event.target.value)}
              value={company}
            />
          </label>
          <label className={labelClass}>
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
          <label
            className={`${labelClass} sm:col-span-2`}
          >
            Address
            <textarea
              autoComplete="street-address"
              className="mt-[7px] block min-h-20 w-full rounded-[10px] border border-border-input bg-surface px-[14px] py-2.5 text-[14px] text-ink outline-none transition focus:border-brand-700 focus:ring-4 focus:ring-brand-700/15"
              maxLength={500}
              onChange={(event) => setAddress(event.target.value)}
              value={address}
            />
          </label>
          {user.role === "supervisor" && (
            <label
              className={`${labelClass} sm:col-span-2`}
            >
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

      <div
        className={`flex flex-wrap items-center gap-2.5 ${
          isPanel
            ? "border-t border-border pt-4"
            : "justify-between border-t border-border px-4 py-3.5 sm:px-5"
        }`}
      >
        <button
          className="inline-flex h-10 items-center justify-center rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
          disabled={pending}
          type="submit"
        >
          {pending ? "Saving customer..." : "Save customer"}
        </button>
        <button
          className="inline-flex h-10 items-center justify-center rounded-[10px] border border-border bg-surface px-[15px] font-sans text-[14px] font-medium text-text transition hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
        {!isPanel && (
          <p className="ml-auto text-xs text-muted">
            Check number validates the phone with its country code.
          </p>
        )}
      </div>
    </form>
  );
}
