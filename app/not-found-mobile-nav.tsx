"use client";

import Image from "next/image";
import Link from "next/link";
import {
  BarChart3,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

interface NavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

const navigation: NavigationItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/customers", label: "Customers", icon: Users },
  { href: "/dashboard/calls", label: "Calls", icon: PhoneCall },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  {
    href: "/dashboard/notifications",
    label: "Notifications",
    icon: Bell,
  },
  { href: "/dashboard/profile", label: "Profile", icon: UserRound },
];

export default function NotFoundMobileNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <>
      <header className="relative z-20 flex items-center justify-between px-5 py-5 sm:px-12 sm:py-7">
        <Link
          aria-label="Nexus CallBridge home"
          className="flex items-center gap-2"
          href="/dashboard"
        >
          <Image
            alt=""
            aria-hidden="true"
            height={32}
            src="/logo.png"
            width={30}
          />
          <span className="font-display text-sm font-bold tracking-tight text-ink sm:text-base">
            Nexus <span className="text-brand-700">CallBridge</span>
          </span>
        </Link>

        <p className="hidden text-xs text-text-2 sm:block">
          Need help?{" "}
          <span className="font-semibold text-brand-700">
            Contact your workspace administrator
          </span>
        </p>

        <button
          aria-controls="not-found-mobile-navigation"
          aria-expanded={open}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-white/80 text-ink shadow-[0_8px_20px_rgba(5,54,33,.06)] backdrop-blur sm:hidden"
          onClick={() => setOpen((current) => !current)}
          type="button"
        >
          {open ? (
            <X aria-hidden="true" className="h-5 w-5" />
          ) : (
            <Menu aria-hidden="true" className="h-5 w-5" />
          )}
        </button>
      </header>

      <div
        aria-hidden={!open}
        className={`fixed inset-0 z-50 sm:hidden ${
          open ? "visible" : "invisible pointer-events-none"
        }`}
      >
        <button
          aria-label="Close navigation menu"
          className={`absolute inset-0 bg-ink/35 transition-opacity ${
            open ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setOpen(false)}
          tabIndex={open ? 0 : -1}
          type="button"
        />

        <aside
          aria-label="Workspace navigation menu"
          className={`absolute inset-y-0 left-0 flex w-[min(20rem,calc(100vw-3rem))] flex-col overflow-y-auto rounded-r-[2rem] bg-page shadow-[0_12px_40px_rgba(5,54,33,.18)] transition-transform duration-300 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
          id="not-found-mobile-navigation"
          inert={!open}
        >
          <div className="flex items-center justify-between px-5 py-4">
            <Link
              aria-label="Nexus CallBridge home"
              className="flex items-center gap-2"
              href="/dashboard"
              onClick={() => setOpen(false)}
            >
              <Image
                alt=""
                aria-hidden="true"
                height={32}
                src="/logo.png"
                width={30}
              />
              <span className="font-display text-lg font-bold tracking-tight text-ink">
                Nexus <span className="text-brand-700">CallBridge</span>
              </span>
            </Link>
            <button
              aria-label="Close navigation menu"
              className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-surface text-ink"
              onClick={() => setOpen(false)}
              type="button"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          <div className="px-5">
            <div className="flex items-center gap-4 py-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-100 text-base font-semibold text-brand-900">
                WA
              </span>
              <span>
                <span className="block text-lg font-semibold text-ink">
                  Workspace Agent
                </span>
                <span className="block text-sm text-muted">Agent</span>
              </span>
            </div>

            <div className="flex min-h-16 items-center justify-between rounded-2xl border border-border bg-surface px-4">
              <span className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-status-available-dot" />
                <span>
                  <span className="block text-xs text-muted">Your status</span>
                  <span className="block text-lg font-semibold text-ink">
                    Available
                  </span>
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className="h-5 w-5 text-muted"
              />
            </div>
          </div>

          <p className="px-8 pb-1 pt-5 text-base font-medium text-muted">
            Workspace
          </p>
          <nav aria-label="Workspace navigation" className="px-5">
            {navigation.map(({ href, label, icon: Icon }) => (
              <Link
                className="flex min-h-12 items-center gap-4 rounded-xl px-3 text-base font-medium text-text-2 transition-colors hover:bg-brand-50 hover:text-ink"
                href={href}
                key={href}
                onClick={() => setOpen(false)}
              >
                <Icon aria-hidden="true" className="h-6 w-6" />
                <span>{label}</span>
              </Link>
            ))}
          </nav>

          <div className="mt-auto px-5 pb-4 pt-4">
            <Link
              className="flex min-h-16 items-center gap-4 rounded-2xl border border-border bg-surface px-4"
              href="/dashboard/calls"
              onClick={() => setOpen(false)}
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-900 text-white">
                <PhoneCall aria-hidden="true" className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink">
                  WebPhone
                </span>
                <span className="block text-sm text-muted">
                  Browser calling
                </span>
              </span>
              <span className="flex items-center gap-2 text-sm font-semibold text-status-available-text">
                <span className="h-2.5 w-2.5 rounded-full bg-status-available-dot" />
                Ready
              </span>
            </Link>

            <Link
              className="mt-3 flex min-h-12 items-center justify-center gap-3 rounded-2xl border border-border bg-surface text-base font-semibold text-ink"
              href="/login"
              onClick={() => setOpen(false)}
            >
              <LogOut aria-hidden="true" className="h-6 w-6" />
              Sign out
            </Link>
            <p className="pt-3 text-center text-xs text-muted">
              © 2026 Nexus CallBridge
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
