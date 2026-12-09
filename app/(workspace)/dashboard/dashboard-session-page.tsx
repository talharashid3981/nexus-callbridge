"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export interface DashboardUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
  isActive: boolean;
}

interface DashboardSessionPageProps {
  requiredRole?: DashboardUser["role"];
  render: (user: DashboardUser) => ReactNode;
}

export default function DashboardSessionPage({
  requiredRole,
  render,
}: DashboardSessionPageProps) {
  const router = useRouter();
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadCurrentUser() {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (response.status === 401) {
          router.replace("/login");
          return;
        }

        const result: {
          message?: string;
          user?: DashboardUser;
        } = await response.json();

        if (!response.ok || !result.user) {
          throw new Error(result.message || "Could not load your account.");
        }

        if (requiredRole && result.user.role !== requiredRole) {
          router.replace(
            result.user.role === "supervisor"
              ? "/dashboard/agents"
              : "/dashboard/profile",
          );
          return;
        }

        setUser(result.user);
      } catch (loadError) {
        if (controller.signal.aborted) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load your account.",
        );
      }
    }

    void loadCurrentUser();
    return () => controller.abort();
  }, [requiredRole, router]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center px-5">
        <div className="w-full max-w-md rounded-[14px] border border-border-subtle bg-white p-6 text-center shadow-sm">
          <h1 className="text-[17px] font-bold tracking-[-0.025em]">
            Unable to open this page
          </h1>
          <p
            aria-live="polite"
            className="mt-3 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
            role="alert"
          >
            {error}
          </p>
          <button
            className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20"
            onClick={() => window.location.reload()}
            type="button"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        aria-label="Loading workspace"
        className="flex min-h-screen items-center justify-center"
        role="status"
      >
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-neutral-300 border-t-black" />
      </div>
    );
  }

  return render(user);
}
