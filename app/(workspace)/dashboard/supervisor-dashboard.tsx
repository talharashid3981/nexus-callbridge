"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import DashboardShell from "./dashboard-shell";

interface DashboardUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
}

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
  isActive: boolean;
}

interface SupervisorDashboardProps {
  user: DashboardUser;
}

export default function SupervisorDashboard({
  user,
}: SupervisorDashboardProps) {
  const router = useRouter();
  const isAgentsPage = usePathname() === "/dashboard/agents";
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [invitePending, setInvitePending] = useState(false);
  const [lookupId, setLookupId] = useState("");
  const [managedUser, setManagedUser] = useState<ManagedUser | null>(null);
  const [managedName, setManagedName] = useState("");
  const [manageMessage, setManageMessage] = useState("");
  const [manageError, setManageError] = useState("");
  const [managePending, setManagePending] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);

  async function inviteAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteMessage("");
    setInviteError("");
    setInvitePending(true);

    try {
      const response = await fetch("/api/auth/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: inviteEmail }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not send the invitation.");
      }

      setInviteMessage(result.message || "Invitation sent.");
      setInviteEmail("");
    } catch (submitError) {
      setInviteError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send the invitation.",
      );
    } finally {
      setInvitePending(false);
    }
  }

  async function findUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setManageMessage("");
    setManageError("");
    setManagedUser(null);
    setManagePending(true);

    try {
      const response = await fetch(
        `/api/users/${encodeURIComponent(lookupId.trim())}`,
        { credentials: "same-origin", cache: "no-store" },
      );
      const result: { message?: string; user?: ManagedUser } =
        await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not find that user.");
      }

      setManagedUser(result.user);
      setManagedName(result.user.name);
    } catch (lookupError) {
      setManageError(
        lookupError instanceof Error
          ? lookupError.message
          : "Could not find that user.",
      );
    } finally {
      setManagePending(false);
    }
  }

  async function updateManagedName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!managedUser) return;

    setManageMessage("");
    setManageError("");
    setManagePending(true);

    try {
      const response = await fetch(
        `/api/users/${encodeURIComponent(managedUser.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ name: managedName }),
        },
      );
      const result: { message?: string; user?: ManagedUser } =
        await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not update this account.");
      }

      setManagedUser(result.user);
      setManagedName(result.user.name);
      setManageMessage("Account profile updated.");
    } catch (updateError) {
      setManageError(
        updateError instanceof Error
          ? updateError.message
          : "Could not update this account.",
      );
    } finally {
      setManagePending(false);
    }
  }

  async function toggleManagedStatus() {
    if (!managedUser) return;

    setManageMessage("");
    setManageError("");
    setManagePending(true);

    try {
      const response = await fetch(
        `/api/users/${encodeURIComponent(managedUser.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ isActive: !managedUser.isActive }),
        },
      );
      const result: { message?: string; user?: ManagedUser } =
        await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not change account status.");
      }

      setManagedUser(result.user);
      setManageMessage(
        result.user.isActive ? "Account activated." : "Account deactivated.",
      );
    } catch (statusError) {
      setManageError(
        statusError instanceof Error
          ? statusError.message
          : "Could not change account status.",
      );
    } finally {
      setManagePending(false);
    }
  }

  async function logout() {
    setLogoutPending(true);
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
    } catch (logoutError) {
      setManageError(
        logoutError instanceof Error
          ? logoutError.message
          : "Could not sign out.",
      );
    } finally {
      setLogoutPending(false);
    }
  }

  return (
    <DashboardShell
      isSigningOut={logoutPending}
      onSignOut={logout}
      user={user}
    >
      {isAgentsPage ? (
        <>
        <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
            Supervisor workspace
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em]">
            Welcome, {user.name}
          </h2>
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
            {user.email}
          </p>
          <p className="mt-4 text-[13px] leading-5 text-muted-foreground">
            Invite agents and manage existing CallBridge accounts.
          </p>
        </section>

        <div className="mt-5 grid grid-cols-1 gap-[18px] lg:grid-cols-2">
          <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-[17px] font-bold tracking-[-0.025em]">
              Invite an agent
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
              An invitation link will be sent to this email. New accounts are
              created as agents; role selection is not exposed here.
            </p>
            <form className="mt-6 space-y-4" onSubmit={inviteAgent}>
              <label className="block text-[13px] font-semibold text-neutral-700">
                Work email
                <input
                  autoComplete="email"
                  className="mt-[7px] block h-11 w-full rounded-[9px] border border-border bg-white px-3 text-foreground outline-none focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10"
                  onChange={(event) => setInviteEmail(event.target.value)}
                  required
                  type="email"
                  value={inviteEmail}
                />
              </label>
              {inviteMessage && (
                <p
                  aria-live="polite"
                  className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
                >
                  {inviteMessage}
                </p>
              )}
              {inviteError && (
                <p
                  aria-live="polite"
                  className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
                  role="alert"
                >
                  {inviteError}
                </p>
              )}
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={invitePending}
                type="submit"
              >
                {invitePending ? "Sending invitation..." : "Send invitation"}
              </button>
            </form>
          </section>

          <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-[17px] font-bold tracking-[-0.025em]">
              Manage an account
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
              Look up an account by its MongoDB user ID to edit its name or
              activation status.
            </p>
            <form
              className="mt-6 flex flex-col gap-3 sm:flex-row"
              onSubmit={findUser}
            >
              <label className="sr-only" htmlFor="managed-user-id">
                MongoDB user ID
              </label>
              <input
                className="block h-11 w-full min-w-0 flex-1 rounded-[9px] border border-border bg-white px-3 text-foreground outline-none placeholder:text-placeholder focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10 sm:w-auto"
                id="managed-user-id"
                onChange={(event) => setLookupId(event.target.value)}
                placeholder="Paste user ID"
                required
                value={lookupId}
              />
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-[9px] border border-border bg-white px-[18px] text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={managePending}
                type="submit"
              >
                Find user
              </button>
            </form>

            {managedUser && (
              <div className="mt-6 rounded-2xl bg-neutral-50 p-5">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-neutral-900">
                      {managedUser.email}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {managedUser.role} · {managedUser.id}
                    </p>
                  </div>
                  <span className="inline-flex items-center rounded-full border border-border-subtle bg-surface-muted px-[9px] py-1 text-[11px] font-semibold text-neutral-700">
                    {managedUser.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <form className="space-y-3" onSubmit={updateManagedName}>
                  <label className="block text-[13px] font-semibold text-neutral-700">
                    Name
                    <input
                      className="mt-[7px] block h-11 w-full rounded-[9px] border border-border bg-white px-3 text-foreground outline-none focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10"
                      maxLength={100}
                      onChange={(event) => setManagedName(event.target.value)}
                      required
                      value={managedName}
                    />
                  </label>
                  <button
                    className="inline-flex min-h-11 items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20 disabled:cursor-not-allowed disabled:opacity-55"
                    disabled={managePending}
                    type="submit"
                  >
                    Save name
                  </button>
                </form>
                <button
                  className="mt-3 inline-flex min-h-11 items-center justify-center rounded-[9px] border border-border bg-white px-[18px] text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20 disabled:cursor-not-allowed disabled:opacity-55"
                  disabled={managePending}
                  onClick={toggleManagedStatus}
                  type="button"
                >
                  {managePending
                    ? "Updating..."
                    : managedUser.isActive
                      ? "Deactivate account"
                      : "Activate account"}
                </button>
              </div>
            )}

            {manageMessage && (
              <p
                aria-live="polite"
                className="mt-4 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
              >
                {manageMessage}
              </p>
            )}
            {manageError && (
              <p
                aria-live="polite"
                className="mt-4 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
                role="alert"
              >
                {manageError}
              </p>
            )}
          </section>
        </div>
        </>
      ) : (
        <>
          <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
              Supervisor dashboard
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-[-0.04em]">
              Welcome back, {user.name}
            </h1>
            <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
              Manage your team and workspace from your supervisor dashboard.
            </p>
          </section>
          <div className="mt-5 grid grid-cols-1 gap-[18px] sm:grid-cols-2">
            <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                Agent management
              </h2>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                Invite agents and manage account access.
              </p>
              <Link
                className="mt-5 inline-flex min-h-11 items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20"
                href="/dashboard/agents"
              >
                Manage agents
              </Link>
            </section>
            <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-[17px] font-bold tracking-[-0.025em]">
                Your profile
              </h2>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                Update your account name or change your password.
              </p>
              <Link
                className="mt-5 inline-flex min-h-11 items-center justify-center rounded-[9px] border border-border bg-white px-[18px] text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20"
                href="/dashboard/profile"
              >
                Open profile
              </Link>
            </section>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
