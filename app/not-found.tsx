import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  CircleHelp,
  LayoutDashboard,
  PhoneOff,
} from "lucide-react";
import NotFoundMobileNav from "./not-found-mobile-nav";

export const metadata: Metadata = {
  title: "Page Not Found",
};

export default function NotFound() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-app-bg text-ink">
      <div aria-hidden="true" className="app-background" />
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-[48%] h-[38rem] w-[38rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-300/25 sm:h-[46rem] sm:w-[46rem]"
      />
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-[48%] h-[29rem] w-[29rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-300/20 sm:h-[35rem] sm:w-[35rem]"
      />

      <NotFoundMobileNav />

      <section className="relative z-10 mx-auto flex min-h-[calc(100svh-92px)] w-full max-w-5xl flex-col items-center justify-center px-4 pb-12 pt-2 text-center sm:px-6 sm:pb-20 sm:translate-y-2.5">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/85 px-4 py-2 text-xs font-medium text-text-2 shadow-[0_8px_24px_rgba(5,54,33,.07)] backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-accent-coral" />
          Error 404 · Page not found
        </div>

        <div className="relative flex w-[520px] max-w-[calc(100vw-2rem)] items-center justify-between gap-2 sm:gap-5">
          <span className="font-display text-[8rem] font-bold leading-none tracking-[-0.09em] text-brand-900 sm:text-[10rem] lg:text-[12rem]">
            4
          </span>
          <span className="relative flex h-28 w-28 items-center justify-center rounded-full bg-brand-700 shadow-[0_18px_45px_rgba(19,157,109,.28)] sm:h-40 sm:w-40 lg:h-44 lg:w-44">
            <span className="absolute inset-[9px] rounded-full border border-white/25" />
            <PhoneOff
              aria-hidden="true"
              className="h-14 w-14 text-white sm:h-20 sm:w-20"
              strokeWidth={2.8}
            />
            <span className="absolute right-1 top-1 h-5 w-5 rounded-full border-4 border-[#edf8f2] bg-accent-coral sm:right-2 sm:top-2 sm:h-6 sm:w-6" />
          </span>
          <span className="font-display text-[8rem] font-bold leading-none tracking-[-0.09em] text-brand-900 sm:text-[10rem] lg:text-[12rem]">
            4
          </span>

          <div className="absolute -left-60 top-[65%] hidden items-center gap-3 rounded-xl border border-white/80 bg-white/90 px-4 py-3 text-left shadow-[0_12px_30px_rgba(5,54,33,.12)] backdrop-blur md:flex">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-coral-soft text-accent-coral">
              <PhoneOff aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-xs font-semibold text-ink">
                Call not answered
              </span>
              <span className="mt-0.5 block text-[10px] text-muted">
                No one picked up this page
              </span>
            </span>
          </div>

          <div className="absolute -right-40 top-[70%] hidden items-center gap-3 rounded-xl border border-white/80 bg-white/90 px-4 py-3 text-left shadow-[0_12px_30px_rgba(5,54,33,.12)] backdrop-blur lg:flex">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
              <CircleHelp aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-xs font-semibold text-ink">
                Number not in service
              </span>
              <span className="mt-0.5 block text-[10px] text-muted">
                Check the link and try again
              </span>
            </span>
          </div>
        </div>

        <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.025em] text-ink sm:text-4xl lg:text-5xl">
          This call didn’t go through
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-7 text-text-2 sm:text-base">
          We couldn’t find the page you’re trying to reach. It may have been
          moved, renamed, or never existed.
        </p>

        <div className="mt-5 flex w-full max-w-[320px] flex-col items-stretch justify-center gap-3 sm:mt-2 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
          <Link
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-900 px-6 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(5,54,33,.18)] transition hover:-translate-y-0.5 hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            href="/dashboard"
          >
            <LayoutDashboard aria-hidden="true" className="h-4 w-4" />
            Back to dashboard
          </Link>
          <Link
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-white/85 px-6 text-sm font-semibold text-ink shadow-[0_8px_20px_rgba(5,54,33,.07)] backdrop-blur transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            href="/login"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Go back
          </Link>
        </div>
      </section>
    </main>
  );
}
