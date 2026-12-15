"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Mic,
  Pause,
  PhoneCall,
  PhoneOff,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import Background from "@/components/background";
import { useToastState } from "@/components/use-toast-state";

const mockAgents = [
  { initials: "OS", color: "bg-brand-900" },
  { initials: "SM", color: "bg-accent-orange" },
  { initials: "BN", color: "bg-accent-coral" },
  { initials: "HQ", color: "bg-[#f4c0a9]" },
  { initials: "HA", color: "bg-[#159d78]" },
  { initials: "AR", color: "bg-[#79d8bc]" },
];

const mockStatuses = [
  { label: "3 Available", color: "bg-status-available-dot" },
  { label: "1 On Call", color: "bg-status-offline-text" },
  { label: "1 Busy", color: "bg-accent-coral" },
  { label: "1 Break", color: "bg-accent-orange" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [, setError] = useToastState("error");

  useEffect(() => {
    const controller = new AbortController();

    async function redirectAuthenticatedUser() {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (response.ok) {
          router.replace("/dashboard");
          router.refresh();
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Could not verify the existing session", error);
        }
      }
    }

    void redirectAuthenticatedUser();
    return () => controller.abort();
  }, [router]);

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
    <main className="relative min-h-screen min-h-svh overflow-x-hidden bg-app-bg px-4 py-6 text-ink sm:px-6 lg:grid lg:place-items-center lg:px-10 lg:py-8">
      <Background />
      <div className="relative z-10 mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_410px_minmax(0,1fr)] lg:gap-7">
        <section
          aria-hidden="true"
          className="order-2 grid grid-cols-1 gap-5 lg:col-start-1 lg:row-start-1 lg:order-1 lg:flex lg:min-h-[580px] lg:flex-col lg:items-center lg:justify-between"
        >
          <article className="w-full max-w-[278px] -rotate-[3deg] rounded-[14px] border border-border bg-surface p-5 shadow-none lg:mt-3">
            <header className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-text-2">Live call</span>
              <span className="inline-flex h-6 items-center gap-1.5 rounded-[12px] bg-brand-50 px-2.5 text-xs font-medium text-status-available-text">
                <span className="h-2 w-2 rounded-full bg-status-available-dot" />
                LIVE
              </span>
            </header>
            <div className="mt-4 flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-700 text-[11px] font-medium text-white">
                BF
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink">Bluebird Foods</p>
                <p className="mt-0.5 text-[11px] text-muted">Incoming · Sara Malik</p>
              </div>
              <span className="font-display text-[17px] font-medium text-brand-700">04:12</span>
            </div>
            <div className="mt-3 flex h-7 items-center justify-center gap-[3px]" aria-hidden="true">
              {[10, 16, 11, 23, 14, 28, 17, 24, 13, 30, 18, 25, 12, 21, 15, 27, 11, 19, 9].map(
                (height, index) => (
                  <span
                    className="w-[3px] rounded-full bg-brand-700"
                    key={`${height}-${index}`}
                    style={{ height }}
                  />
                ),
              )}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-surface-soft text-muted">
                <Mic className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-surface-soft text-muted">
                <Pause className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <span className="ml-auto grid h-11 w-11 place-items-center rounded-[16px] bg-accent-coral text-white shadow-[0_8px_16px_rgba(250,128,105,0.3)]">
                <PhoneOff className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
            </div>
          </article>

          <article className="w-full max-w-[250px] -rotate-[2deg] rounded-[14px] border border-border bg-surface p-5 shadow-none lg:mb-3 lg:ml-6">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-text-2">Agents</span>
              <span className="text-[11px] text-muted">6 active</span>
            </div>
            <div className="mt-4 flex items-center pl-1">
              {mockAgents.map((agent) => (
                <span
                  className={`-ml-1 grid h-8 w-8 place-items-center rounded-full border-2 border-white text-[11px] font-medium text-white ${agent.color}`}
                  key={agent.initials}
                >
                  {agent.initials}
                </span>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {mockStatuses.map((status) => (
                <span
                  className="inline-flex h-6 items-center gap-1.5 rounded-[12px] bg-surface-soft px-2.5 text-xs font-medium text-text"
                  key={status.label}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${status.color}`} />
                  {status.label}
                </span>
              ))}
            </div>
          </article>
        </section>

        <section className="order-1 z-10 mx-auto min-h-[580px] w-full max-w-[410px] rounded-[38px] border border-border bg-page px-7 py-7 shadow-[0_18px_40px_-18px_rgba(5,54,33,.20)] sm:px-12 sm:py-[29px] lg:col-start-2 lg:row-start-1 lg:order-2">
          <div className="flex flex-col items-center">
            <span
              aria-hidden="true"
              className="grid h-12 w-12 place-items-center rounded-[12px] bg-brand-900 shadow-none"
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
            <h1 className="font-display text-[27px] font-medium leading-[1.2] tracking-[-0.03em]">
              Welcome <span className="text-brand-700">back</span>
            </h1>
            <p className="mt-1 text-[13px] leading-5 text-text-2">
              Sign in to your CallBridge workspace
            </p>
          </header>

          <form onSubmit={handleSubmit} className="login-form mt-[19px] grid gap-[18px]">
            <label className="block text-[13px] font-medium leading-[1.4] text-text">
              Email address
              <span className="mt-[7px] block h-11 rounded-[10px] border border-border-input bg-surface px-[14px] focus-within:border-brand-700 focus-within:shadow-[0_0_0_4px_rgba(19,157,109,0.14)]">
                <span className="flex h-full items-center gap-[10px]">
                  <Mail aria-hidden="true" className="h-[17px] w-[17px] shrink-0 text-muted" strokeWidth={1.8} />
                  <input
                    autoComplete="email"
                    aria-label="Email address"
                    className="h-full w-full min-w-0 border-0 bg-transparent text-[14px] font-normal text-ink outline-none placeholder:text-muted focus:border-0 focus:ring-0"
                    name="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@company.com"
                    required
                    type="email"
                    value={email}
                  />
                </span>
              </span>
            </label>

            <label className="block text-[13px] font-medium leading-[1.4] text-text">
              Password
              <span className="mt-[7px] block h-11 rounded-[10px] border border-border-input bg-surface px-[14px] focus-within:border-brand-700 focus-within:shadow-[0_0_0_4px_rgba(19,157,109,0.14)]">
                <span className="flex h-full items-center gap-[10px]">
                  <LockKeyhole
                    aria-hidden="true"
                    className="h-[18px] w-[18px] shrink-0 text-muted"
                    strokeWidth={1.8}
                  />
                  <input
                    autoComplete="current-password"
                    aria-label="Password"
                    className="h-full w-full min-w-0 border-0 bg-transparent text-[14px] font-normal text-ink outline-none placeholder:text-muted focus:border-0 focus:ring-0"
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
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                    onClick={() => setPasswordVisible((visible) => !visible)}
                    type="button"
                  >
                    {passwordVisible ? (
                      <EyeOff aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.8} />
                    ) : (
                      <Eye
                        aria-hidden="true"
                        className="h-[18px] w-[18px]"
                        strokeWidth={1.8}
                      />
                    )}
                  </button>
                </span>
              </span>
            </label>

            <div className="flex items-center justify-between gap-4 pt-0.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-text">
                <input
                  checked={rememberMe}
                  className="peer sr-only"
                  onChange={(event) => setRememberMe(event.target.checked)}
                  type="checkbox"
                />
                <span className="grid h-[17px] w-[17px] place-items-center rounded-[5px] border border-border-input bg-surface text-transparent peer-checked:border-brand-700 peer-checked:bg-brand-700 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-700">
                  <Check aria-hidden="true" className="h-3 w-3" strokeWidth={2.5} />
                </span>
                Remember me
              </label>
              <Link
                className="font-medium text-brand-700 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                href="/forgot-password"
              >
                Forgot password?
              </Link>
            </div>

            <button
              className="mt-1 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-brand-900 bg-brand-900 px-[15px] font-sans text-[14px] font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(5,54,33,0.35)] transition-colors hover:border-brand-700 hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
              disabled={pending}
              type="submit"
            >
              {pending ? "Signing in..." : "Sign in"}
              {!pending && (
                <ArrowRight aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.8} />
              )}
            </button>
          </form>

          <div className="my-[17px] flex items-center gap-3 text-xs font-medium text-muted">
            <span className="h-px flex-1 bg-border" />
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <LockKeyhole aria-hidden="true" className="h-3 w-3" strokeWidth={1.8} />
              Secure workspace access
            </span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <p className="flex min-h-[58px] items-start gap-2.5 rounded-[14px] bg-cream px-3.5 py-3 text-[11px] leading-[18px] text-text-2">
            <CircleAlert aria-hidden="true" className="mt-0.5 h-[15px] w-[15px] shrink-0 text-accent-orange" strokeWidth={1.8} />
            <span>
              New to Nexus CallBridge? Contact your workspace administrator.
            </span>
          </p>
        </section>

        <section
          aria-hidden="true"
          className="order-3 grid grid-cols-1 gap-5 lg:col-start-3 lg:row-start-1 lg:flex lg:min-h-[580px] lg:flex-col lg:items-center lg:justify-between"
        >
          <article className="w-full max-w-[268px] rotate-[2deg] rounded-[14px] border border-border bg-surface p-5 shadow-none lg:mt-5 lg:mr-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-text-2">Today</span>
              <span className="text-[11px] text-muted">10 calls</span>
            </div>
            <div className="mt-4 flex items-center gap-4">
              <div className="relative grid h-[72px] w-[72px] shrink-0 place-items-center rounded-full bg-[conic-gradient(#139d6d_0_50%,#fa8069_50%_70%,#f1c0a6_70%_100%)]">
                <div className="grid h-[54px] w-[54px] content-center rounded-full bg-white text-center">
                  <span className="font-display text-[17px] font-medium leading-5 text-ink">50%</span>
                  <span className="text-[11px] text-muted">answered</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-[11px] text-text-2">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-[3px] bg-status-available-dot" />
                  <span className="flex-1">Answered</span>
                  <span className="font-medium text-text">5</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-[3px] bg-accent-coral" />
                  <span className="flex-1">Missed</span>
                  <span className="font-medium text-text">2</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-[3px] bg-[#f4c0a6]" />
                  <span className="flex-1">Other</span>
                  <span className="font-medium text-text">3</span>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-[11px]">
              <span className="text-text-2">Average call</span>
              <span className="font-display font-medium text-text">08:00</span>
            </div>
          </article>

          <article className="flex min-h-[82px] w-full max-w-[300px] items-center gap-3 rounded-[14px] border border-border bg-surface p-4 shadow-none lg:mb-[112px] lg:mr-2">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] bg-coral-soft text-accent-coral">
              <PhoneCall className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink">Missed call</p>
              <p className="mt-0.5 truncate text-[11px] text-text-2">
                CarePlus Clinic · Bilal Noor
              </p>
            </div>
            <span className="self-start whitespace-nowrap text-[11px] text-muted">2 min ago</span>
          </article>
        </section>
      </div>
    </main>
  );
}
