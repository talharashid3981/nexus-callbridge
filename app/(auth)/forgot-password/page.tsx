"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { FormEvent, useState } from "react";
import Background from "@/components/background";
import { useToastState } from "@/components/use-toast-state";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [, setMessage] = useToastState("success");
  const [, setError] = useToastState("error");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setPending(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email }),
      });
      const result: { message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not request a reset link.");
      }

      setMessage(result.message || "Check your email for next steps.");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not request a reset link.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="relative flex min-h-screen min-h-svh items-center justify-center overflow-hidden bg-app-bg px-4 py-6 text-ink">
      <Background />
      <section className="relative z-10 w-full max-w-[410px] rounded-[28px] border border-border bg-page px-7 py-7 sm:px-12 sm:py-9">
        <div className="flex flex-col items-center">
          <span
            aria-hidden="true"
            className="grid h-12 w-12 place-items-center rounded-[13px] bg-brand-900 shadow-[0_5px_12px_rgba(5,54,33,0.2)]"
          >
            <Image
              alt=""
              className="h-8 w-[29px] object-contain"
              height={968}
              src="/logo.png"
              width={855}
            />
          </span>
          <p className="mt-2.5 font-display text-[13px] font-medium tracking-[-0.02em] text-text">
            Nexus CallBridge
          </p>
        </div>
        <header className="mt-[21px] text-center">
          <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.045em] sm:text-[31px]">
            Forgot your password?
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-text-2">
            Enter your workspace email and we’ll send a password reset link if
            an active account exists.
          </p>
        </header>

        <form className="login-form mt-6 grid gap-4" onSubmit={handleSubmit}>
          <label className="block text-[11px] font-semibold leading-4 text-text">
            Email address
            <span className="mt-1 block h-12 rounded-[10px] border border-border bg-surface px-3.5 focus-within:border-brand-700 focus-within:shadow-[0_0_0_4px_rgba(19,157,109,0.14)]">
              <span className="flex h-full items-center gap-3">
                <Mail
                  aria-hidden="true"
                  className="h-[18px] w-[18px] shrink-0 text-muted"
                  strokeWidth={1.8}
                />
                <input
                  autoComplete="email"
                  className="h-full w-full min-w-0 border-0 bg-transparent text-[13px] font-normal text-ink outline-none placeholder:text-muted focus:border-0 focus:ring-0"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </span>
            </span>
          </label>
          <button
            className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-brand-900 bg-brand-900 px-[18px] text-sm font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(5,54,33,0.35)] transition-colors hover:border-brand-700 hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
            disabled={pending}
            type="submit"
          >
            {pending ? "Sending..." : "Send reset link"}
            {!pending && (
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20">
                <ArrowRight
                  aria-hidden="true"
                  className="h-[18px] w-[18px]"
                  strokeWidth={1.8}
                />
              </span>
            )}
          </button>
        </form>

        <div className="my-[17px] flex items-center gap-3 text-[10px] font-medium text-muted">
          <span className="h-px flex-1 bg-border" />
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <LockKeyhole aria-hidden="true" className="h-3 w-3" strokeWidth={1.8} />
            Secure workspace access
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <Link
          className="flex items-center justify-center gap-2 text-[13px] font-semibold text-brand-700 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          href="/login"
        >
          <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.8} />
          Back to sign in
        </Link>
      </section>
    </main>
  );
}
