"use client";

import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";

export default function ClickToCallButton({
  customerId,
  phoneKind = "primary",
  disabled = false,
  label = "Call",
}: {
  customerId: string;
  phoneKind?: "primary" | "alternate";
  disabled?: boolean;
  label?: string;
}) {
  const [availabilityStatus, setAvailabilityStatus] = useState("Offline");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/users/me/presence", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result: {
          message?: string;
          user?: { availabilityStatus: string };
        } = await response.json();
        if (!response.ok || !result.user) {
          throw new Error(result.message || "Could not load your call availability.");
        }
        setAvailabilityStatus(result.user.availabilityStatus);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error("Could not load agent availability for calling", error);
          toast.error(
            error instanceof Error
              ? error.message
              : "Could not load your call availability.",
          );
        }
      });

    function onAvailability(event: Event) {
      const status = (event as CustomEvent<{ status?: string }>).detail?.status;
      if (status) setAvailabilityStatus(status);
    }
    window.addEventListener("nexus:agent-availability", onAvailability);
    window.addEventListener("nexus:availability-updated", onAvailability);
    return () => {
      controller.abort();
      window.removeEventListener("nexus:agent-availability", onAvailability);
      window.removeEventListener("nexus:availability-updated", onAvailability);
    };
  }, []);

  function startCall() {
    window.dispatchEvent(
      new CustomEvent("nexus:call-customer", {
        detail: { customerId, phoneKind },
      }),
    );
  }

  return (
    <button
      className={`inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border px-[15px] font-sans text-[14px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-50 ${
        phoneKind === "primary"
          ? "border-brand-900 bg-brand-900 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(5,54,33,.35)] hover:bg-brand-700"
          : "border-border bg-surface text-text hover:bg-surface-soft"
      }`}
      disabled={disabled || availabilityStatus !== "Available"}
      onClick={startCall}
      type="button"
      title={
        availabilityStatus === "Available"
          ? undefined
          : "Set your status to Available before placing a call."
      }
    >
      <Phone aria-hidden="true" className="h-[18px] w-[18px]" />
      {label}
    </button>
  );
}
