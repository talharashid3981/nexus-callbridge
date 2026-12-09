"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

export default function AcceptInvitationPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen min-h-svh items-center justify-center bg-background px-4 py-6 text-sm text-muted-foreground">
          Loading invitation...
        </main>
      }
    >
      <AcceptInvitationForm />
    </Suspense>
  );
}

function AcceptInvitationForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!token) {
      setError("This invitation link is missing its token. Ask your supervisor for a new invitation.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/auth/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token, name, password }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not accept the invitation.");
      }

      setMessage("Your account is ready. Sign in to continue.");
      setName("");
      setPassword("");
      setConfirmPassword("");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not accept the invitation.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen min-h-svh items-center justify-center bg-background px-4 py-6 text-foreground">
      <section className="w-full max-w-[400px] rounded-2xl border border-border-subtle bg-white p-6 shadow-sm sm:p-7">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] bg-foreground text-[19px] font-bold tracking-[-0.06em] text-white"
          >
            N
          </span>
          <div>
            <p className="text-[15px] font-bold leading-[1.15] tracking-[-0.02em]">
              Nexus CallBridge
            </p>
            <p className="mt-[3px] text-[11px] leading-[1.3] text-muted-foreground">
              Secure workspace access
            </p>
          </div>
        </div>
        <header className="mt-6 text-center">
          <h1 className="text-[30px] font-bold leading-[1.08] tracking-[-0.055em] sm:text-[34px]">
            Create your account
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            Complete your invitation to join your workspace.
          </p>
        </header>

        <form className="mt-5 grid gap-3.5" onSubmit={handleSubmit}>
          <label className="block text-xs font-semibold text-neutral-700">
            Your name
            <input
              autoComplete="name"
              className="mt-1.5 block h-[46px] w-full rounded-[9px] border border-border bg-white px-[13px] text-foreground outline-none transition focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10 placeholder:text-placeholder"
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          <label className="block text-xs font-semibold text-neutral-700">
            Password
            <input
              autoComplete="new-password"
              className="mt-1.5 block h-[46px] w-full rounded-[9px] border border-border bg-white px-[13px] text-foreground outline-none transition focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10 placeholder:text-placeholder"
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <label className="block text-xs font-semibold text-neutral-700">
            Confirm password
            <input
              autoComplete="new-password"
              className="mt-1.5 block h-[46px] w-full rounded-[9px] border border-border bg-white px-[13px] text-foreground outline-none transition focus:border-neutral-600 focus:outline-3 focus:outline-neutral-900/10 placeholder:text-placeholder"
              minLength={8}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              type="password"
              value={confirmPassword}
            />
          </label>
          {message && (
            <p
              aria-live="polite"
              className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
            >
              {message}
            </p>
          )}
          {error && (
            <p
              aria-live="polite"
              className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-neutral-700"
              role="alert"
            >
              {error}
            </p>
          )}
          <button
            className="inline-flex min-h-11 w-full items-center justify-center rounded-[9px] border border-foreground bg-foreground px-[18px] text-sm font-semibold text-white transition-colors hover:border-ink-secondary hover:bg-ink-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20 disabled:cursor-not-allowed disabled:opacity-55"
            disabled={pending || !token}
            type="submit"
          >
            {pending ? "Creating account..." : "Accept invitation"}
          </button>
        </form>

        <Link
          className="mt-6 block text-center text-[13px] font-semibold text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20"
          href="/login"
        >
          Already have an account? Sign in
        </Link>
      </section>
    </main>
  );
}
