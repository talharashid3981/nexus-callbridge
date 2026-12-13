export type ToastKind = "success" | "error" | "info" | "warning";

export interface ToastPayload {
  kind: ToastKind;
  message: string;
}

type ToastListener = (payload: ToastPayload) => void;

const listeners = new Set<ToastListener>();
const pendingToasts: ToastPayload[] = [];

export function subscribeToasts(listener: ToastListener) {
  listeners.add(listener);
  pendingToasts.forEach(listener);
  pendingToasts.length = 0;
  return () => {
    listeners.delete(listener);
  };
}

function showToast(kind: ToastKind, message: string) {
  const normalizedMessage = message.trim();
  if (typeof window === "undefined" || !normalizedMessage) return;

  const payload = { kind, message: normalizedMessage };
  if (listeners.size > 0) {
    listeners.forEach((listener) => listener(payload));
    return;
  }

  pendingToasts.push(payload);
  if (pendingToasts.length > 4) pendingToasts.shift();
}

export const toast = {
  success: (message: string) => showToast("success", message),
  error: (message: string) => showToast("error", message),
  info: (message: string) => showToast("info", message),
  warning: (message: string) => showToast("warning", message),
};
