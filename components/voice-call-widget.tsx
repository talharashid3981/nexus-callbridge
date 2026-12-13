"use client";

import { Call, Device } from "@twilio/voice-sdk";
import {
  ChevronDown,
  Phone,
  PhoneIncoming,
  PhoneOff,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import PhoneNumberInput from "@/components/phone-number-input";
import { useRealtime } from "@/components/realtime-provider";
import { useToastState } from "@/components/use-toast-state";

type AgentAvailabilityStatus =
  | "Available"
  | "On Call"
  | "Busy"
  | "Break"
  | "Offline";

type VoiceStatus =
  | "Connecting"
  | "Ready"
  | "Initiating"
  | "Ringing"
  | "In Progress"
  | "Completed"
  | "Rejected"
  | "Busy"
  | "Failed"
  | "No Answer"
  | "Unavailable";

interface CallCustomer {
  id: string;
  fullName: string;
  primaryPhone: string;
}

interface ActiveCall {
  id: string;
  direction: "Incoming" | "Outgoing";
  customer: CallCustomer | null;
  phoneNumber: string;
}

interface OutgoingCallRequest {
  customerId?: string;
  phoneNumber?: string;
  phoneKind?: "primary" | "alternate";
  customerPhoneKind?: "primary" | "alternate";
}

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remaining = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remaining}`;
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function friendlyError(error: unknown) {
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = String(error.message);
    if (/busy/i.test(message)) return "The destination is busy.";
    if (/permission|microphone|audioinput/i.test(message)) {
      return "Allow microphone access in your browser and try again.";
    }
    return message.slice(0, 300);
  }
  return "The call could not be connected.";
}

function notifyAvailability(status: AgentAvailabilityStatus) {
  window.dispatchEvent(
    new CustomEvent("nexus:availability-updated", { detail: { status } }),
  );
}

async function syncVoicePresence(registered: boolean) {
  const response = await fetch("/api/voice/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ registered }),
  });
  if (!response.ok) {
    const result: { message?: string } = await response.json();
    throw new Error(result.message || "Browser phone presence could not be synchronized.");
  }
}

export default function VoiceCallWidget() {
  const { socket } = useRealtime();
  const deviceRef = useRef<Device | null>(null);
  const currentCallRef = useRef<Call | null>(null);
  const currentCallIdRef = useRef("");
  const callStartedAtRef = useRef<number | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<VoiceStatus>("Connecting");
  const [twilioConfigured, setTwilioConfigured] = useState<boolean | null>(null);
  const [agentAvailability, setAgentAvailability] =
    useState<AgentAvailabilityStatus>("Offline");
  const [eligibleAgent, setEligibleAgent] = useState(false);
  const [callStatus, setCallStatus] = useState<VoiceStatus | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [incoming, setIncoming] = useState(false);
  const [liveCall, setLiveCall] = useState(false);
  const [callConnected, setCallConnected] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [error, setError] = useToastState("error");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [actionPending, setActionPending] = useState(false);

  const loadCall = useCallback(async (callId: string) => {
    try {
      const response = await fetch(`/api/calls/${encodeURIComponent(callId)}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result: {
        message?: string;
        call?: {
          id: string;
          direction: "Incoming" | "Outgoing";
          customer: CallCustomer | null;
          callerNumber: string;
          receiverNumber: string;
        };
      } = await response.json();
      if (!response.ok || !result.call) {
        throw new Error(result.message || "Call details are unavailable.");
      }
      const customerCallNumber =
        result.call.direction === "Incoming"
          ? result.call.callerNumber
          : result.call.receiverNumber;
      setActiveCall({
        id: result.call.id,
        direction: result.call.direction,
        customer: result.call.customer,
        phoneNumber: customerCallNumber,
      });
    } catch (loadError) {
      setError(friendlyError(loadError));
    }
  }, [setError]);

  const reportFailure = useCallback(async (callId: string, message: string) => {
    try {
      const response = await fetch(`/api/calls/${encodeURIComponent(callId)}/fail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ message: message.slice(0, 500) }),
      });
      if (!response.ok) {
        const result: { message?: string } = await response.json();
        if (response.status === 409) {
          notifyAvailability("Available");
          return;
        }
        throw new Error(result.message || "Call failure could not be saved.");
      }
      notifyAvailability("Available");
    } catch {
      setError("The call failed and its status could not be synchronized.");
    }
  }, [setError]);

  const attachCall = useCallback(
    (call: Call, callId: string, direction: "Incoming" | "Outgoing") => {
      currentCallRef.current = call;
      currentCallIdRef.current = callId;
      setCallStatus(direction === "Incoming" ? "Ringing" : "Initiating");
      setLiveCall(true);
      setCallConnected(false);
      if (direction === "Incoming") notifyAvailability("On Call");
      setIncoming(direction === "Incoming");
      setExpanded(true);
      setError("");

      call.on("ringing", () => setCallStatus("Ringing"));
      let accepted = false;
      const onAccepted = () => {
        if (accepted) return;
        accepted = true;
        setCallStatus("In Progress");
        setCallConnected(true);
        setIncoming(false);
        callStartedAtRef.current = Date.now();
        if (direction === "Incoming") {
          void fetch(`/api/calls/${encodeURIComponent(callId)}/accept`, {
            method: "POST",
            credentials: "same-origin",
          }).then(async (response) => {
            if (!response.ok) {
              const result: { message?: string } = await response.json();
              throw new Error(result.message || "Call status could not be synchronized.");
            }
          }).catch((acceptError: unknown) =>
            setError(friendlyError(acceptError)),
          );
        }
      };
      call.on("accept", onAccepted);
      if (call.status() === "open") onAccepted();
      call.on("disconnect", () => {
        setCallStatus((current) =>
          current === "Busy" || current === "Failed" || current === "No Answer"
            ? current
            : "Completed",
        );
        setIncoming(false);
        setLiveCall(false);
        setCallConnected(false);
        call.disconnect();
        currentCallRef.current = null;
        currentCallIdRef.current = "";
        callStartedAtRef.current = null;
        setElapsedSeconds(0);
        notifyAvailability("Available");
      });
      call.on("cancel", () => {
        setCallStatus("No Answer");
        setIncoming(false);
        setLiveCall(false);
        setCallConnected(false);
        currentCallRef.current = null;
        currentCallIdRef.current = "";
        callStartedAtRef.current = null;
        setElapsedSeconds(0);
        notifyAvailability("Available");
      });
      call.on("reject", () => {
        setCallStatus("Rejected");
        setIncoming(false);
        setLiveCall(false);
        setCallConnected(false);
        currentCallRef.current = null;
        currentCallIdRef.current = "";
        callStartedAtRef.current = null;
        setElapsedSeconds(0);
        notifyAvailability("Available");
      });
      call.on("error", (callError) => {
        const message = friendlyError(callError);
        setError(message);
        setCallStatus(/busy/i.test(message) ? "Busy" : "Failed");
        setIncoming(false);
        setLiveCall(false);
        setCallConnected(false);
        currentCallRef.current = null;
        currentCallIdRef.current = "";
        callStartedAtRef.current = null;
        setElapsedSeconds(0);
        void reportFailure(callId, message);
      });
    },
    [reportFailure, setError],
  );

  const startOutgoingCall = useCallback(
    async (detail: OutgoingCallRequest) => {
      if (agentAvailability !== "Available") {
        setExpanded(true);
        setError("Set your availability to Available before placing a call.");
        return;
      }
      if (currentCallRef.current) {
        setExpanded(true);
        setError("End the current call before starting another.");
        return;
      }

      if (
        twilioConfigured !== true ||
        !deviceRef.current ||
        deviceStatus !== "Ready"
      ) {
        setExpanded(true);
        setError(
          twilioConfigured === null || deviceStatus === "Connecting"
            ? "The browser phone is still checking Twilio configuration."
            : "Twilio is configured, but the browser phone is unavailable. Reconnect before calling.",
        );
        return;
      }

      setExpanded(true);
      setError("");
      setCallStatus("Initiating");
      setActionPending(true);
      let callId = "";
      try {
        const response = await fetch("/api/calls/outgoing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            ...(detail.customerId ? { customerId: detail.customerId } : {}),
            ...(detail.phoneNumber ? { phoneNumber: detail.phoneNumber } : {}),
            customerPhoneKind:
              detail.customerPhoneKind ?? detail.phoneKind ?? "primary",
          }),
        });
        const result: {
          message?: string;
          call?: { id: string; customerName: string; phoneNumber: string };
        } = await response.json();
        if (!response.ok || !result.call) {
          throw new Error(result.message || "Could not start this call.");
        }
        callId = result.call.id;
        currentCallIdRef.current = callId;
        setLiveCall(true);
        notifyAvailability("On Call");
        setActiveCall({
          id: callId,
          direction: "Outgoing",
          customer: {
            id: detail.customerId ?? "",
            fullName: result.call.customerName,
            primaryPhone: result.call.phoneNumber,
          },
          phoneNumber: result.call.phoneNumber,
        });
        const call = await deviceRef.current.connect({
          params: { callId },
        });
        attachCall(call, callId, "Outgoing");
      } catch (callError) {
        const message = friendlyError(callError);
        setError(message);
        setCallStatus(/busy/i.test(message) ? "Busy" : "Failed");
        setLiveCall(false);
        setCallConnected(false);
        currentCallRef.current = null;
        currentCallIdRef.current = "";
        callStartedAtRef.current = null;
        if (callId) await reportFailure(callId, message);
      } finally {
        setActionPending(false);
      }
    },
    [
      agentAvailability,
      attachCall,
      deviceStatus,
      reportFailure,
      setError,
      twilioConfigured,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    async function loadAvailability() {
      try {
        const response = await fetch("/api/users/me/presence", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const result: {
          user?: { availabilityStatus: AgentAvailabilityStatus };
        } = await response.json();
        if (response.ok && result.user) {
          setAgentAvailability(result.user.availabilityStatus);
        }
      } catch {
        if (!controller.signal.aborted) {
          setAgentAvailability("Offline");
        }
      }
    }

    function onAgentAvailability(event: Event) {
      const status = (event as CustomEvent<{ status?: string }>).detail?.status;
      if (
        status === "Available" ||
        status === "On Call" ||
        status === "Busy" ||
        status === "Break" ||
        status === "Offline"
      ) {
        setAgentAvailability(status);
      }
    }
    function onAgentState(event: {
      availabilityStatus: AgentAvailabilityStatus;
      isOnline: boolean;
    }) {
      setAgentAvailability(
        event.availabilityStatus === "On Call"
          ? "On Call"
          : event.isOnline
            ? event.availabilityStatus
            : "Offline",
      );
    }

    void loadAvailability();
    window.addEventListener("nexus:agent-availability", onAgentAvailability);
    window.addEventListener("nexus:availability-updated", onAgentAvailability);
    socket?.on("agent:state", onAgentState);
    return () => {
      controller.abort();
      window.removeEventListener("nexus:agent-availability", onAgentAvailability);
      window.removeEventListener("nexus:availability-updated", onAgentAvailability);
      socket?.off("agent:state", onAgentState);
    };
  }, [socket]);

  useEffect(() => {
    let disposed = false;
    let device: Device | null = null;

    async function initializeDevice() {
      try {
        const response = await fetch("/api/voice/token", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (response.status === 401 || response.status === 403) {
          if (!disposed) {
            setEligibleAgent(false);
            setDeviceStatus("Unavailable");
          }
          return;
        }
        const result: { message?: string; token?: string } =
          await response.json();
        if (
          response.status === 503 &&
          result.message === "Twilio Voice is not configured on the server"
        ) {
          if (!disposed) {
            setTwilioConfigured(false);
            setEligibleAgent(true);
            setDeviceStatus("Unavailable");
          }
          return;
        }
        if (!response.ok || !result.token) {
          throw new Error(result.message || "Could not initialize browser calling.");
        }
        if (disposed) return;

        setTwilioConfigured(true);
        setEligibleAgent(true);
        device = new Device(result.token, {
          logLevel: "error",
          closeProtection: true,
        });
        deviceRef.current = device;
        device.on("registered", () => {
          setDeviceStatus("Ready");
          void syncVoicePresence(true).catch((presenceError: unknown) =>
            setError(friendlyError(presenceError)),
          );
        });
        device.on("unregistered", () => {
          setDeviceStatus("Unavailable");
          void syncVoicePresence(false).catch((presenceError: unknown) =>
            setError(friendlyError(presenceError)),
          );
        });
        device.on("error", (deviceError) => setError(friendlyError(deviceError)));
        device.on("incoming", (call) => {
          const parameters = Object.fromEntries(call.customParameters.entries());
          const callId = parameters.callId;
          if (!callId) {
            call.reject();
            setError("An incoming call was missing its call reference.");
            return;
          }
          setIncoming(true);
          setExpanded(true);
          setCallStatus("Ringing");
          notifyAvailability("On Call");
          void loadCall(callId);
          attachCall(call, callId, "Incoming");
        });
        device.on("tokenWillExpire", async () => {
          try {
            const tokenResponse = await fetch("/api/voice/token", {
              cache: "no-store",
              credentials: "same-origin",
            });
            const tokenResult: { message?: string; token?: string } =
              await tokenResponse.json();
            if (!tokenResponse.ok || !tokenResult.token) {
              throw new Error(tokenResult.message || "Could not renew the voice session.");
            }
            device?.updateToken(tokenResult.token);
          } catch (tokenError) {
            setError(friendlyError(tokenError));
            setDeviceStatus("Unavailable");
          }
        });
        await device.register();
      } catch (deviceError) {
        if (!disposed) {
          setTwilioConfigured(null);
          setEligibleAgent(true);
          setDeviceStatus("Unavailable");
          setError(friendlyError(deviceError));
        }
      }
    }

    void initializeDevice();
    return () => {
      disposed = true;
      if (device) {
        device.disconnectAll();
        void syncVoicePresence(false).catch((presenceError: unknown) =>
          console.error("Could not clear the browser phone registration", presenceError),
        );
        device.destroy();
      }
      if (deviceRef.current === device) deviceRef.current = null;
    };
  }, [attachCall, loadCall, setError]);

  useEffect(() => {
    if (deviceStatus !== "Ready") return;
    const heartbeat = window.setInterval(() => {
      void syncVoicePresence(true).catch((presenceError: unknown) =>
        setError(friendlyError(presenceError)),
      );
    }, 60_000);
    return () => window.clearInterval(heartbeat);
  }, [deviceStatus, setError]);

  useEffect(() => {
    function onCallRequested(event: Event) {
      const detail = (event as CustomEvent<OutgoingCallRequest>).detail;
      if (detail) void startOutgoingCall(detail);
    }
    function onSignOut() {
      deviceRef.current?.disconnectAll();
      deviceRef.current?.destroy();
      deviceRef.current = null;
      void syncVoicePresence(false).catch((presenceError: unknown) =>
        console.error("Could not clear the browser phone registration", presenceError),
      );
      currentCallRef.current = null;
      currentCallIdRef.current = "";
      setLiveCall(false);
      setCallConnected(false);
      notifyAvailability("Offline");
      callStartedAtRef.current = null;
      setDeviceStatus("Unavailable");
      setEligibleAgent(false);
      setCallStatus(null);
      setActiveCall(null);
    }
    window.addEventListener("nexus:call-customer", onCallRequested);
    window.addEventListener("nexus:voice-signout", onSignOut);
    return () => {
      window.removeEventListener("nexus:call-customer", onCallRequested);
      window.removeEventListener("nexus:voice-signout", onSignOut);
    };
  }, [startOutgoingCall]);

  useEffect(() => {
    if (!callConnected || !callStartedAtRef.current) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(
        Math.floor((Date.now() - (callStartedAtRef.current ?? Date.now())) / 1000),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callConnected]);

  async function rejectIncomingCall() {
    const callId = currentCallIdRef.current;
    if (!callId) return;
    setActionPending(true);
    setError("");
    try {
      const response = await fetch(`/api/calls/${encodeURIComponent(callId)}/reject`, {
        method: "POST",
        credentials: "same-origin",
      });
      const result: { message?: string } = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not reject call.");
      currentCallRef.current?.reject();
      setCallStatus("Rejected");
      setIncoming(false);
      currentCallRef.current = null;
      currentCallIdRef.current = "";
      callStartedAtRef.current = null;
      setElapsedSeconds(0);
      setLiveCall(false);
      setCallConnected(false);
      notifyAvailability("Available");
    } catch (rejectError) {
      setError(friendlyError(rejectError));
    } finally {
      setActionPending(false);
    }
  }

  async function endCall() {
    const callId = currentCallIdRef.current;
    if (!callId) return;
    if (incoming && callStatus === "Ringing") {
      await rejectIncomingCall();
      return;
    }
    setActionPending(true);
    setError("");
    try {
      const response = await fetch(`/api/calls/${encodeURIComponent(callId)}/terminate`, {
        method: "POST",
        credentials: "same-origin",
      });
      const result: { message?: string } = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not end the call.");
      currentCallRef.current?.disconnect();
      setCallStatus("Completed");
      setIncoming(false);
      currentCallRef.current = null;
      currentCallIdRef.current = "";
      callStartedAtRef.current = null;
      setElapsedSeconds(0);
      setLiveCall(false);
      setCallConnected(false);
      notifyAvailability("Available");
    } catch (endError) {
      setError(friendlyError(endError));
    } finally {
      setActionPending(false);
    }
  }

  function submitDialer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!phoneNumber.trim()) return;
    void startOutgoingCall({ phoneNumber });
  }

  function sendDialpadTone(tone: string) {
    try {
      currentCallRef.current?.sendDigits(tone);
    } catch (toneError) {
      setError(friendlyError(toneError));
    }
  }

  const isFinishedCall =
    callStatus === "Completed" ||
    callStatus === "Rejected" ||
    callStatus === "Busy" ||
    callStatus === "Failed" ||
    callStatus === "No Answer";

  if (!eligibleAgent) return null;

  return (
    <aside className="fixed bottom-3 right-3 z-50 w-[min(18.75rem,calc(100vw-1.5rem))]">
      {!expanded ? (
        <button
          aria-label={`Open browser phone. Status: ${deviceStatus}`}
          className="ml-auto flex min-h-11 items-center gap-2 rounded-full border border-brand-900 bg-brand-900 px-4 text-sm font-semibold text-surface shadow-[0_8px_24px_rgba(7,21,15,0.16)] transition hover:bg-brand-700"
          onClick={() => setExpanded(true)}
          type="button"
        >
          <Phone aria-hidden="true" className="h-4 w-4 text-brand-300" />
          {deviceStatus === "Ready" ? "WebPhone" : "WebPhone unavailable"}
          <span
            aria-hidden="true"
            className={`ml-auto h-2 w-2 rounded-full ${deviceStatus === "Ready" ? "bg-brand-300" : "bg-status-busy-dot"}`}
          />
        </button>
      ) : (
        <section
          aria-label="Browser calling interface"
          aria-live="polite"
          className="relative rounded-[16px] border border-border bg-surface text-text shadow-[0_12px_32px_rgba(7,21,15,0.16)]"
        >
          <header className="flex min-h-[52px] items-center justify-between gap-3 rounded-t-[15px] border-b border-border bg-surface px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-900 text-surface">
                <Phone aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold leading-4 text-ink">
                  WebPhone
                </p>
                <span
                  className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    deviceStatus === "Ready"
                      ? "bg-status-available-bg text-status-available-text"
                      : "bg-status-busy-bg text-status-busy-text"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      deviceStatus === "Ready"
                        ? "bg-status-available-dot"
                        : "bg-status-busy-dot"
                    }`}
                  />
                  {callConnected
                    ? "On call"
                    : incoming || liveCall
                      ? callStatus === "Ringing"
                        ? "Ringing"
                        : "Connecting"
                    : activeCall && isFinishedCall
                      ? callStatus
                    : deviceStatus === "Ready"
                      ? "Ready"
                      : callStatus ?? `Device ${deviceStatus.toLowerCase()}`}
                </span>
              </div>
            </div>
            <button
              aria-label="Minimize calling interface"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/30 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={incoming || liveCall || actionPending}
              onClick={() => setExpanded(false)}
              type="button"
            >
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            </button>
          </header>
          {activeCall ? (
            <>
              <div className="relative isolate overflow-hidden bg-brand-900 px-4 pb-4 pt-3.5 text-center text-surface">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  <span className="absolute left-1/2 top-[49%] h-[218px] w-[218px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-300/[0.08]" />
                  <span className="absolute left-1/2 top-[49%] h-[168px] w-[168px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-300/[0.1]" />
                  <span className="absolute left-1/2 top-[49%] h-[122px] w-[122px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-300/[0.14]" />
                </div>
                <p className="relative z-10 text-[11px] font-medium text-brand-300">
                  {incoming && callStatus === "Ringing"
                    ? "Incoming call"
                    : callConnected
                      ? "Connected"
                      : isFinishedCall
                        ? callStatus === "Completed"
                          ? "Call ended"
                          : callStatus
                      : callStatus === "Ringing"
                        ? "Ringing..."
                        : "Calling..."}
                </p>
                <div className="relative z-10 mx-auto mt-2.5 grid h-[68px] w-[68px] place-items-center rounded-full border-[5px] border-brand-300/20 bg-brand-300 text-[20px] font-semibold text-brand-900 shadow-[0_0_0_4px_rgba(98,218,176,0.12)]">
                  {getInitials(
                    activeCall.customer?.fullName || "Unknown caller",
                  )}
                </div>
                <h2 className="relative z-10 mt-2.5 truncate text-[16px] font-semibold leading-5 text-white">
                  {activeCall.customer?.fullName || "Unknown caller"}
                </h2>
                <p className="relative z-10 mt-0.5 truncate text-[12px] text-brand-300">
                  {activeCall.phoneNumber || "Number unavailable"}
                </p>
                {callConnected ? (
                  <div className="relative z-10 mt-2.5 inline-flex items-center gap-2 rounded-full border border-brand-300/15 bg-brand-300/10 px-2.5 py-1 text-[10px] font-medium text-brand-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-300" />
                    In progress
                    <span aria-hidden="true" className="text-brand-300/50">·</span>
                    <span className="font-mono tabular-nums">
                      {formatElapsed(elapsedSeconds)}
                    </span>
                  </div>
                ) : !isFinishedCall ? (
                  <div className="relative z-10 mx-auto mt-3 flex max-w-[220px] items-center justify-center gap-2 text-[9px] text-brand-300/70">
                    <span
                      className={
                        callStatus === "Initiating" || callStatus === "Ringing"
                          ? "text-brand-300"
                          : undefined
                      }
                    >
                      Connecting
                    </span>
                    <span aria-hidden="true" className="h-px w-4 bg-brand-300/25" />
                    <span
                      className={
                        callStatus === "Ringing"
                          ? "text-brand-300"
                          : undefined
                      }
                    >
                      Ringing
                    </span>
                    <span aria-hidden="true" className="h-px w-4 bg-brand-300/25" />
                    <span>Connected</span>
                  </div>
                ) : null}
              </div>
              <div className="space-y-3 bg-surface p-3.5">
            {incoming && callStatus === "Ringing" ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-brand-700 px-3 text-[13px] font-semibold text-surface transition hover:bg-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/30 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={actionPending}
                  onClick={() => currentCallRef.current?.accept()}
                  type="button"
                >
                  <PhoneIncoming aria-hidden="true" className="h-4 w-4" />
                  Answer
                </button>
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-coral-soft bg-coral-soft px-3 text-[13px] font-semibold text-status-missed-text transition hover:border-accent-coral hover:bg-accent-coral hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral/30 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={actionPending}
                  onClick={() => void rejectIncomingCall()}
                  type="button"
                >
                  <PhoneOff aria-hidden="true" className="h-4 w-4" />
                  Reject
                </button>
                <p className="col-span-2 text-center text-[10px] text-muted">
                  Answering sets your status to On Call.
                </p>
              </div>
            ) : liveCall ? (
              <button
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-accent-coral px-3 text-[13px] font-semibold text-white transition hover:bg-accent-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral/30 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={actionPending}
                onClick={() => void endCall()}
                type="button"
              >
                <PhoneOff aria-hidden="true" className="h-4 w-4" />
                {actionPending ? "Ending call..." : "End call"}
              </button>
            ) : null}
            {callConnected && (
              <details className="group rounded-[10px] border border-border bg-surface">
                <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between px-3 text-[11px] font-medium text-text-2 marker:content-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
                  Call keypad
                  <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="border-t border-border p-3">
                  <PhoneNumberInput
                    id="voice-dialer-tones"
                    keypadMode="tone"
                    label="Call keypad"
                    onChange={() => undefined}
                    onDialpadTone={sendDialpadTone}
                    showKeypad
                    value={activeCall.phoneNumber}
                    variant="dialer"
                  />
                </div>
              </details>
            )}
              </div>
            </>
          ) : (
            <div className="space-y-3.5 rounded-b-[15px] bg-surface p-3.5">
              <form className="space-y-3" onSubmit={submitDialer}>
                <PhoneNumberInput
                  id="voice-dialer-number"
                  label="Dial an assigned customer"
                  onChange={setPhoneNumber}
                  required
                  showKeypad
                  value={phoneNumber}
                  variant="dialer"
                  disabled={actionPending}
                />
                <button
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-brand-900 px-3 text-[13px] font-semibold text-surface transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/30 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={
                    twilioConfigured !== true ||
                    deviceStatus !== "Ready" ||
                    agentAvailability !== "Available" ||
                    actionPending
                  }
                  type="submit"
                >
                  <Phone aria-hidden="true" className="h-4 w-4" />
                  {actionPending
                    ? "Calling..."
                    : agentAvailability === "Available"
                      ? "Call"
                      : `${agentAvailability} — calls paused`}
                </button>
                <p className="text-center text-[10px] leading-4 text-muted">
                  {twilioConfigured === false
                    ? "Twilio is not configured. Configure Twilio to place calls."
                    : "Set your status to Available and connect the browser phone to call."}
                </p>
              </form>
            </div>
          )}
            {deviceStatus === "Unavailable" && !error && (
              <p className="m-3.5 mt-0 rounded-lg border border-status-busy-bg bg-status-busy-bg px-3 py-2 text-xs text-status-busy-text">
                {twilioConfigured === false
                  ? "Twilio calling is not configured on the server."
                  : "Browser calling is unavailable. Check Twilio configuration and reload this page."}
              </p>
            )}
        </section>
      )}
    </aside>
  );
}
