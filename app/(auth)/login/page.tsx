"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { FormEvent, useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to sign in.");
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to sign in. Please try again.",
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
            Welcome back
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            Sign in to your CallBridge workspace
          </p>
        </header>

        <form onSubmit={handleSubmit} className="mt-5 grid gap-3.5">
          <label className="flex h-12 items-center gap-2.5 rounded-[10px] border border-border bg-white px-3.5 text-muted-foreground transition focus-within:border-neutral-600 focus-within:outline-3 focus-within:outline-neutral-900/10">
            <Mail aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={1.8} />
            <span className="sr-only">Email address</span>
            <input
              autoComplete="email"
              className="h-full w-full min-w-0 border-0 bg-transparent text-foreground outline-none placeholder:text-placeholder"
              name="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              required
              type="email"
              value={email}
            />
          </label>

          <label className="flex h-12 items-center gap-2.5 rounded-[10px] border border-border bg-white px-3.5 text-muted-foreground transition focus-within:border-neutral-600 focus-within:outline-3 focus-within:outline-neutral-900/10">
            <LockKeyhole
              aria-hidden="true"
              className="h-5 w-5 shrink-0"
              strokeWidth={1.8}
            />
            <span className="sr-only">Password</span>
            <input
              autoComplete="current-password"
              className="h-full w-full min-w-0 border-0 bg-transparent text-foreground outline-none placeholder:text-placeholder"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
              type={passwordVisible ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={passwordVisible ? "Hide password" : "Show password"}
              aria-pressed={passwordVisible}
              className="rounded-md p-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              onClick={() => setPasswordVisible((visible) => !visible)}
              type="button"
            >
              {passwordVisible ? (
                <Eye aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
              ) : (
                <EyeOff
                  aria-hidden="true"
                  className="h-5 w-5"
                  strokeWidth={1.8}
                />
              )}
            </button>
          </label>

          <div className="flex items-center justify-between gap-4 px-1 py-1 text-sm">
            <label className="flex cursor-pointer items-center gap-2.5 text-neutral-800">
              <input
                checked={rememberMe}
                className="h-4 w-4 accent-foreground"
                onChange={(event) => setRememberMe(event.target.checked)}
                type="checkbox"
              />
              Remember me
            </label>
            <Link
              className="text-[13px] font-semibold text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-neutral-900/20"
              href="/forgot-password"
            >
              Forgot password?
            </Link>
          </div>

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
            disabled={pending}
            type="submit"
          >
            {pending ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="my-5 flex items-center gap-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
          <span className="h-px flex-1 bg-neutral-200" />
          Secure workspace access
          <span className="h-px flex-1 bg-neutral-200" />
        </div>

        <p className="mx-auto max-w-xs text-center text-sm leading-6 text-neutral-700">
          New to Nexus CallBridge? Contact your workspace administrator.
        </p>
      </section>
    </main>
  );
}
