"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AgentDashboard from "./agent-dashboard";
import SupervisorDashboard from "./supervisor-dashboard";

interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
  isActive: boolean;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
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
          user?: CurrentUser;
        } = await response.json();

        if (!response.ok || !result.user) {
          throw new Error(result.message || "Could not load your account.");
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
  }, [router]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center px-5">
        <div className="w-full max-w-md rounded-[14px] border border-border-subtle bg-white p-6 text-center shadow-sm">
          <h1 className="text-[17px] font-bold tracking-[-0.025em]">
            Unable to open your workspace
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

  if (user.role === "supervisor") {
    return <SupervisorDashboard user={user} />;
  }

  return <AgentDashboard user={user} />;
}
