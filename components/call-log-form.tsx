"use client";

import { FormEvent, useEffect, useState } from "react";
import { Info } from "lucide-react";
import PhoneNumberInput from "@/components/phone-number-input";
import { useToastState } from "@/components/use-toast-state";
import {
  loadAccessibleCustomerOptions,
  loadAgentOptions,
  type ActiveAgentOption,
  type CustomerOption,
} from "@/lib/customers/client";
import {
  callDirections,
  callDispositions,
  callOutcomes,
  getCallOutcomeFromStatus,
  manualCallStatuses,
  type CallDisposition,
  type CallOutcome,
  type ManualCallStatus,
} from "@/lib/calls/constants";
import type { DashboardUser } from "@/app/(workspace)/dashboard/dashboard-session-page";

const fieldClass =
  "mt-[7px] block h-11 w-full rounded-[10px] border border-border-input bg-surface px-[14px] text-[14px] text-ink outline-none transition focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15 disabled:cursor-not-allowed disabled:bg-surface-soft";

export default function CallLogForm({
  user,
  onCreated,
  onCancel,
}: {
  user: DashboardUser;
  onCreated: (callId: string) => void;
  onCancel: () => void;
}) {
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [agents, setAgents] = useState<ActiveAgentOption[]>([]);
  const [optionsError, setOptionsError] = useState("");
  const [, setError] = useToastState("error");
  const [saving, setSaving] = useState(false);
  const [customerId, setCustomerId] = useState("");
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
  const [disposition, setDisposition] =
    useState<CallDisposition | "">("");
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpAt, setFollowUpAt] = useState("");
  const [customerFeedback, setCustomerFeedback] = useState("");

  useEffect(() => {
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
  }, [user.role]);

  const selectedCustomer = customers.find(
    (customer) => customer.id === customerId,
  );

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
      const result: {
        message?: string;
        call?: { id: string };
      } = await response.json();
      if (!response.ok || !result.call) {
        throw new Error(result.message || "Could not save this call log.");
      }
      onCreated(result.call.id);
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

  return (
    <form className="space-y-5" onSubmit={createCallLog}>
      <div className="flex items-start gap-2.5 rounded-[11px] border border-status-busy-bg bg-status-busy-bg px-3 py-2.5 text-[12px] leading-5 text-status-busy-text">
        <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          This form records an interaction that has already taken place. It
          does not place or connect a call.
        </p>
      </div>

      {optionsError && (
        <p
          aria-live="polite"
          className="rounded-lg border border-border bg-surface-soft px-3 py-2.5 text-xs text-text"
          role="alert"
        >
          {optionsError}
        </p>
      )}

      <section>
        <h3 className="text-[13px] font-semibold text-ink">Call details</h3>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-[12px] font-medium text-text">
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
          <fieldset>
            <legend className="text-[12px] font-medium text-text">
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
                  className={`rounded-[8px] px-2 text-[12px] font-medium ${
                    direction === item
                      ? "border border-border bg-surface text-brand-900"
                      : "text-text-2"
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
          <fieldset className="sm:col-span-2">
            <legend className="text-[12px] font-medium text-text">
              Customer phone used
            </legend>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              <label className="inline-flex items-center gap-2 text-[12px] text-text-2">
                <input
                  checked={customerPhoneKind === "primary"}
                  className="h-4 w-4 accent-brand-700"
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
                <label className="inline-flex items-center gap-2 text-[12px] text-text-2">
                  <input
                    checked={customerPhoneKind === "alternate"}
                    className="h-4 w-4 accent-brand-700"
                    name="customer-phone-used"
                    onChange={() => setCustomerPhoneKind("alternate")}
                    type="radio"
                  />
                  Alternate · {selectedCustomer.alternatePhone}
                </label>
              )}
            </div>
          </fieldset>
          <PhoneNumberInput
            compact
            id="panel-call-other-party-number"
            label="Company / other party phone"
            onChange={setOtherPartyNumber}
            required
            value={otherPartyNumber}
          />
          <label className="block text-[12px] font-medium text-text">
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
          <label className="block text-[12px] font-medium text-text">
            Call start time
            <input
              className={fieldClass}
              onChange={(event) => setStartedAt(event.target.value)}
              required
              type="datetime-local"
              value={startedAt}
            />
          </label>
          <label className="block text-[12px] font-medium text-text">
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
          </label>
          <label className="block text-[12px] font-medium text-text">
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
            <label className="block text-[12px] font-medium text-text sm:col-span-2">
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

      <section>
        <h3 className="text-[13px] font-semibold text-ink">Interaction</h3>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-[12px] font-medium text-text">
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
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block text-[12px] font-medium text-text">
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
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block text-[12px] font-medium text-text sm:col-span-2">
            Call subject
            <input
              className={fieldClass}
              maxLength={500}
              onChange={(event) => setCallRegarding(event.target.value)}
              value={callRegarding}
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium text-text sm:col-span-2">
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
              className="relative h-5 w-9 rounded-full bg-border-input transition after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:bg-brand-700 peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-700"
            />
            Follow-up required
          </label>
          {followUpRequired && (
            <label className="block text-[12px] font-medium text-text sm:col-span-2">
              Follow-up date and time (optional)
              <input
                className={fieldClass}
                onChange={(event) => setFollowUpAt(event.target.value)}
                type="datetime-local"
                value={followUpAt}
              />
            </label>
          )}
          <label className="block text-[12px] font-medium text-text">
            Customer feedback
            <textarea
              className="mt-[7px] min-h-20 w-full rounded-[10px] border border-border-input bg-surface px-[14px] py-2 text-[14px] text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
              maxLength={2000}
              onChange={(event) => setCustomerFeedback(event.target.value)}
              value={customerFeedback}
            />
          </label>
          <label className="block text-[12px] font-medium text-text">
            Call notes
            <textarea
              className="mt-[7px] min-h-20 w-full rounded-[10px] border border-border-input bg-surface px-[14px] py-2 text-[14px] text-ink outline-none focus:border-brand-700 focus:outline-4 focus:outline-brand-700/15"
              maxLength={5000}
              onChange={(event) => setNotes(event.target.value)}
              value={notes}
            />
          </label>
        </div>
      </section>

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <button
          className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-brand-900 bg-brand-900 px-4 text-[12px] font-semibold text-surface hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
          disabled={saving}
          type="submit"
        >
          {saving ? "Saving call..." : "Save call log"}
        </button>
        <button
          className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-[12px] font-semibold text-text hover:bg-surface-soft"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
