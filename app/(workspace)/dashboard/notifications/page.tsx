"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import DashboardSessionPage, {
  type DashboardUser,
} from "../dashboard-session-page";
import DashboardShell from "../dashboard-shell";
import NotificationInbox from "./notification-inbox";
import { useToastState } from "@/components/use-toast-state";

function NotificationsDashboard({ user }: { user: DashboardUser }) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [, setSignOutError] = useToastState("error");

  async function signOut() {
    setIsSigningOut(true);
    setSignOutError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        throw new Error("Could not sign out. Please try again.");
      }
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setSignOutError(
        error instanceof Error ? error.message : "Could not sign out.",
      );
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <DashboardShell
      isSigningOut={isSigningOut}
      onSignOut={signOut}
      user={user}
    >
      <NotificationInbox user={user} />
    </DashboardShell>
  );
}

export default function NotificationsPage() {
  return (
    <DashboardSessionPage
      render={(user) => <NotificationsDashboard user={user} />}
    />
  );
}
