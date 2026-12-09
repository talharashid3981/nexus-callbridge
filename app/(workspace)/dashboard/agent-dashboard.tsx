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

interface AgentDashboardProps {
  user: DashboardUser;
}

export default function AgentDashboard({ user }: AgentDashboardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isProfilePage = pathname === "/dashboard/profile";
  const [name, setName] = useState(user.name);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profilePending, setProfilePending] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordPending, setPasswordPending] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileMessage("");
    setProfileError("");
    setProfilePending(true);

    try {
      const response = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name }),
      });
      const result: { message?: string; user?: { name: string } } =
        await response.json();

      if (!response.ok || !result.user) {
        throw new Error(result.message || "Could not update your profile.");
      }

      setName(result.user.name);
      setProfileMessage("Your profile has been updated.");
    } catch (submitError) {
      setProfileError(
        submitError instanceof Error
          ? submitError.message
          : "Could not update your profile.",
      );
    } finally {
      setProfilePending(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");
    setPasswordPending(true);

    try {
      const response = await fetch("/api/users/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not change your password.");
      }

      setPasswordMessage(result.message || "Password changed. Sign in again.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (submitError) {
      setPasswordError(
        submitError instanceof Error
          ? submitError.message
          : "Could not change your password.",
      );
    } finally {
      setPasswordPending(false);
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
      setProfileError(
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
      {isProfilePage ? (
        <>
        <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
            Account profile
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em]">
            Welcome, {user.name}
          </h2>
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
            {user.email}
          </p>
          <p className="mt-4 max-w-2xl text-[13px] leading-5 text-muted-foreground">
            Manage your workspace profile and password.
          </p>
        </section>

        <div className="mt-5 grid grid-cols-1 gap-[18px] lg:grid-cols-2">
          <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-[17px] font-bold tracking-[-0.025em]">
              Profile
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
              Update your display name. Your sign-in email is managed by your
              workspace.
            </p>
            <form className="mt-6 space-y-4" onSubmit={updateProfile}>
              <label className="block text-[13px] font-semibold text-neutral-700">
                Name
                <input
                  autoComplete="name"
                  className="mt-[7px] block h-11 w-full rounded-[9px] border border-border bg-white px-3 text-foreground outline-none focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10"
                  maxLength={100}
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
              </label>
              <label className="block text-[13px] font-semibold text-neutral-700">
                Email
                <input
                  className="mt-[7px] block h-11 w-full rounded-[9px] border border-border bg-white px-3 text-foreground outline-none read-only:bg-surface-muted read-only:text-muted-foreground focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10"
                  readOnly
                  value={user.email}
                />
              </label>
              {profileMessage && (
                <p
                  aria-live="polite"
                  className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
                >
                  {profileMessage}
                </p>
              )}
              {profileError && (
                <p
                  aria-live="polite"
                  className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
                  role="alert"
                >
                  {profileError}
                </p>
              )}
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={profilePending}
                type="submit"
              >
                {profilePending ? "Saving..." : "Save profile"}
              </button>
            </form>
          </section>

          <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-[17px] font-bold tracking-[-0.025em]">
              Change password
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
              Use at least 8 characters. You’ll need to sign in again afterward.
            </p>
            <form className="mt-6 space-y-4" onSubmit={changePassword}>
              <label className="block text-[13px] font-semibold text-neutral-700">
                Current password
                <input
                  autoComplete="current-password"
                  className="mt-[7px] block h-11 w-full rounded-[9px] border border-border bg-white px-3 text-foreground outline-none focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10"
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                  type="password"
                  value={currentPassword}
                />
              </label>
              <label className="block text-[13px] font-semibold text-neutral-700">
                New password
                <input
                  autoComplete="new-password"
                  className="mt-[7px] block h-11 w-full rounded-[9px] border border-border bg-white px-3 text-foreground outline-none focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10"
                  minLength={8}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  type="password"
                  value={newPassword}
                />
              </label>
              {passwordMessage && (
                <p
                  aria-live="polite"
                  className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
                >
                  {passwordMessage}{" "}
                  <Link
                    className="text-[13px] font-semibold text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20"
                    href="/login"
                  >
                    Go to sign in
                  </Link>
                </p>
              )}
              {passwordError && (
                <p
                  aria-live="polite"
                  className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
                  role="alert"
                >
                  {passwordError}
                </p>
              )}
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={passwordPending}
                type="submit"
              >
                {passwordPending ? "Updating..." : "Update password"}
              </button>
            </form>
          </section>
        </div>
        </>
      ) : (
        <section className="rounded-[14px] border border-border-subtle bg-white p-5 shadow-sm sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
            Agent dashboard
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.04em]">
            Welcome back, {user.name}
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
            Your account is active. Call activity and performance tools will
            appear here as the next CallBridge phases are added.
          </p>
          <Link
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20"
            href="/dashboard/profile"
          >
            Manage profile
          </Link>
        </section>
      )}
    </DashboardShell>
  );
}
