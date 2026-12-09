"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  Users,
  type LucideIcon,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

interface DashboardUser {
  name: string;
  email: string;
  role: "agent" | "supervisor";
}

interface DashboardShellProps {
  children: ReactNode;
  isSigningOut: boolean;
  onSignOut: () => void;
  user: DashboardUser;
}

interface NavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: readonly DashboardUser["role"][];
}

const navigation: NavigationItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["agent", "supervisor"],
  },
  {
    href: "/dashboard/agents",
    label: "Agents",
    icon: Users,
    roles: ["supervisor"],
  },
  {
    href: "/dashboard/profile",
    label: "Profile",
    icon: UserRound,
    roles: ["agent", "supervisor"],
  },
] as const;

function Brand() {
  return (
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
          Secure workspace
        </p>
      </div>
    </div>
  );
}

export default function DashboardShell({
  children,
  isSigningOut,
  onSignOut,
  user,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const visibleNavigation = navigation.filter((item) =>
    item.roles.includes(user.role),
  );
  const currentPage =
    visibleNavigation.find((item) => item.href === pathname)?.label ??
    "Dashboard";

  useEffect(() => {
    if (!mobileNavigationOpen) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileNavigationOpen(false);
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavigationOpen]);

  function renderNavigation() {
    return (
      <nav aria-label={`${user.role} navigation`} className="space-y-1">
        {visibleNavigation.map(({ href, icon: Icon, label }) => {
          const isActive = pathname === href;

          return (
            <Link
              key={href}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-neutral-100 text-foreground"
                  : "text-neutral-600 hover:bg-neutral-50 hover:text-foreground"
              }`}
              href={href}
              onClick={() => setMobileNavigationOpen(false)}
            >
              <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border-subtle bg-white lg:flex">
        <div className="border-b border-border-subtle px-5 py-5">
          <Brand />
        </div>
        <div className="px-3 py-5">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
            Workspace
          </p>
          {renderNavigation()}
        </div>
        <div className="mt-auto border-t border-border-subtle px-5 py-4">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {user.email}
          </p>
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
            {user.role}
          </p>
        </div>
      </aside>

      <div
        aria-hidden={!mobileNavigationOpen}
        className={`fixed inset-0 z-40 lg:hidden ${
          mobileNavigationOpen
            ? "visible"
            : "invisible pointer-events-none"
        }`}
      >
        <button
          aria-label="Close navigation menu"
          className={`absolute inset-0 bg-black/35 transition-opacity ${
            mobileNavigationOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setMobileNavigationOpen(false)}
          tabIndex={mobileNavigationOpen ? 0 : -1}
          type="button"
        />
        <aside
          aria-label={`${user.role} navigation menu`}
          className={`absolute inset-y-0 left-0 flex w-[min(18rem,calc(100vw-3rem))] flex-col border-r border-border-subtle bg-white shadow-xl transition-transform ${
            mobileNavigationOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          id="mobile-dashboard-navigation"
          inert={!mobileNavigationOpen}
        >
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-5">
            <Brand />
            <button
              aria-label="Close navigation menu"
              className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              onClick={() => setMobileNavigationOpen(false)}
              type="button"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
          <div className="px-3 py-5">
            <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
              Workspace
            </p>
            {renderNavigation()}
          </div>
          <div className="mt-auto border-t border-border-subtle px-5 py-4">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {user.email}
            </p>
            <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              {user.role}
            </p>
          </div>
        </aside>
      </div>

      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border-subtle bg-white/95 backdrop-blur">
          <div className="mx-auto flex min-h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              aria-controls="mobile-dashboard-navigation"
              aria-expanded={mobileNavigationOpen}
              aria-label={
                mobileNavigationOpen ? "Close navigation menu" : "Open navigation menu"
              }
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground lg:hidden"
              onClick={() =>
                setMobileNavigationOpen((isOpen) => !isOpen)
              }
              type="button"
            >
              {mobileNavigationOpen ? (
                <X aria-hidden="true" className="h-5 w-5" />
              ) : (
                <Menu aria-hidden="true" className="h-5 w-5" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold sm:text-base">
                {currentPage}
              </p>
              <p className="hidden text-xs text-muted-foreground sm:block">
                {user.role === "supervisor"
                  ? "Supervisor workspace"
                  : "Agent workspace"}
              </p>
            </div>

            <div className="hidden text-right sm:block">
              <p className="max-w-40 truncate text-sm font-medium">
                {user.name}
              </p>
              <p className="text-[11px] capitalize text-muted-foreground">
                {user.role}
              </p>
            </div>
            <button
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-not-allowed disabled:opacity-55 sm:px-4"
              disabled={isSigningOut}
              onClick={onSignOut}
              type="button"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
              <span className="hidden sm:inline">
                {isSigningOut ? "Signing out..." : "Sign out"}
              </span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex min-w-0 items-center gap-2 text-xs text-neutral-500">
              {pathname === "/dashboard" ? (
                <li aria-current="page" className="truncate font-medium text-neutral-700">
                  Dashboard
                </li>
              ) : (
                <>
                  <li className="shrink-0">
                    <Link
                      className="hover:text-foreground"
                      href="/dashboard"
                    >
                      Dashboard
                    </Link>
                  </li>
                  <li aria-hidden="true">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  <li
                    aria-current="page"
                    className="truncate font-medium text-neutral-700"
                  >
                    {currentPage}
                  </li>
                </>
              )}
            </ol>
          </nav>
          {children}
        </main>
      </div>
    </div>
  );
}
