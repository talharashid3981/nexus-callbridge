"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  subscribeToasts,
  toast,
  type ToastKind,
  type ToastPayload,
} from "@/lib/toast";

interface ToastItem extends ToastPayload {
  id: number;
}

const toastStyles: Record<
  ToastKind,
  { className: string; Icon: typeof Info; duration: number }
> = {
  success: {
    className: "border-status-available-bg bg-status-available-bg text-status-available-text",
    Icon: CheckCircle2,
    duration: 4500,
  },
  error: {
    className: "border-coral-soft bg-coral-soft text-status-missed-text",
    Icon: AlertCircle,
    duration: 6500,
  },
  info: {
    className: "border-blue-200 bg-blue-50 text-blue-950",
    Icon: Info,
    duration: 5000,
  },
  warning: {
    className: "border-status-busy-bg bg-status-busy-bg text-status-busy-text",
    Icon: TriangleAlert,
    duration: 5500,
  },
};

function isToastKind(kind: unknown): kind is ToastKind {
  return (
    kind === "success" ||
    kind === "error" ||
    kind === "info" ||
    kind === "warning"
  );
}

export default function ToastProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const activeTimers = timers.current;
    function onToast(payload: ToastPayload) {
      if (!isToastKind(payload.kind) || !payload.message.trim()) return;
      const id = ++nextId.current;
      const item = { ...payload, message: payload.message.trim(), id };
      setToasts((current) => [...current.slice(-3), item]);
      timers.current.set(
        id,
        window.setTimeout(() => dismiss(id), toastStyles[item.kind].duration),
      );
    }

    function onUnhandledRejection(event: PromiseRejectionEvent) {
      const reason = event.reason;
      const message =
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "An unexpected error occurred. Please try again.";
      toast.error(message.slice(0, 300));
    }

    function onWindowError(event: ErrorEvent) {
      if (!event.message || event.message === "Script error.") return;
      toast.error(event.message.slice(0, 300));
    }

    const unsubscribe = subscribeToasts(onToast);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("error", onWindowError);
    return () => {
      unsubscribe();
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.removeEventListener("error", onWindowError);
      activeTimers.forEach((timer) => window.clearTimeout(timer));
      activeTimers.clear();
    };
  }, [dismiss]);

  return (
    <>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 left-4 z-[120] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        role="region"
      >
        {toasts.map((item) => {
          const { Icon, className } = toastStyles[item.kind];
          return (
            <div
              aria-live={item.kind === "error" ? "assertive" : "polite"}
              className={`pointer-events-auto flex items-start gap-3 rounded-[16px] border p-4 shadow-[0_18px_40px_-18px_rgba(5,54,33,.20)] ${className}`}
              key={item.id}
              role={item.kind === "error" ? "alert" : "status"}
            >
              <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[13px] font-medium">
                {item.message}
              </p>
              <button
                aria-label="Dismiss notification"
                className="rounded-[10px] p-1 opacity-70 transition hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                onClick={() => dismiss(item.id)}
                type="button"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
