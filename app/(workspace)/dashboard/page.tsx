"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAppReady } from "@/components/app-ready-context";
import AgentDashboard from "./agent-dashboard";
import SupervisorDashboard from "./supervisor-dashboard";
import WorkspaceLoader from "@/components/workspace-loader";

interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
  isActive: boolean;
  availabilityStatus:
    | "Available"
    | "On Call"
    | "Busy"
    | "Break"
    | "Offline";
  availabilityUpdatedAt: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const signalAppReady = useAppReady();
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
          signalAppReady();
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
        if (result.user.role === "agent") {
          signalAppReady();
        }
      } catch (loadError) {
        if (controller.signal.aborted) {
          return;
        }
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load your account.",
        );
        signalAppReady();
      }
    }

    void loadCurrentUser();
    return () => controller.abort();
  }, [router, setError, signalAppReady]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center px-5">
        <div className="w-full max-w-md rounded-[14px] border border-border bg-surface p-6 text-center shadow-none">
          <h1 className="text-[17px] font-bold tracking-[-0.025em]">
            Unable to open your workspace
          </h1>
          <p
            aria-live="polite"
            className="mt-3 rounded-lg border border-border bg-surface-soft px-3 py-2.5 text-[13px] leading-5 text-text"
            role="alert"
          >
            {error}
          </p>
          <button
            className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-foreground bg-brand-900 px-[18px] text-sm font-semibold text-surface transition-colors hover:border-ink-secondary hover:bg-brand-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700/15"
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
    return <WorkspaceLoader />;
  }

  if (user.role === "supervisor") {
    return <SupervisorDashboard user={user} />;
  }

  return <AgentDashboard user={user} />;
}
