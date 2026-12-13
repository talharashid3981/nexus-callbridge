"use client";

import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { useRealtime } from "@/components/realtime-provider";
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
  const { socket } = useRealtime();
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
    function onAgentState(event: {
      availabilityStatus: string;
      isOnline: boolean;
    }) {
      setAvailabilityStatus(
        event.availabilityStatus === "On Call"
          ? "On Call"
          : event.isOnline
            ? event.availabilityStatus
            : "Offline",
      );
    }
    window.addEventListener("nexus:agent-availability", onAvailability);
    window.addEventListener("nexus:availability-updated", onAvailability);
    socket?.on("agent:state", onAgentState);
    return () => {
      controller.abort();
      window.removeEventListener("nexus:agent-availability", onAvailability);
      window.removeEventListener("nexus:availability-updated", onAvailability);
      socket?.off("agent:state", onAgentState);
    };
  }, [socket]);

  function startCall() {
    window.dispatchEvent(
      new CustomEvent("nexus:call-customer", {
        detail: { customerId, phoneKind },
      }),
    );
  }

  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2.5 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
        phoneKind === "primary"
          ? "border-brand-900 bg-brand-900 text-white hover:bg-brand-700"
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
      <Phone aria-hidden="true" className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
