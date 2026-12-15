"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  UserRound,
  Users,
  type LucideIcon,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import NotificationCenter from "@/components/notification-center";

interface DashboardUser {
  id: string;
  name: string;
  email: string;
  role: "agent" | "supervisor";
}

interface DashboardShellProps {
  children: ReactNode;
  headerActions?: ReactNode;
  isSigningOut: boolean;
  notificationCount?: number;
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
    href: "/dashboard/customers",
    label: "Customers",
    icon: Users,
    roles: ["agent", "supervisor"],
  },
  {
    href: "/dashboard/calls",
    label: "Calls",
    icon: PhoneCall,
    roles: ["agent", "supervisor"],
  },
  {
    href: "/dashboard/analytics",
    label: "Analytics",
    icon: BarChart3,
    roles: ["agent", "supervisor"],
  },
  {
    href: "/dashboard/notifications",
    label: "Notifications",
    icon: Bell,
    roles: ["agent", "supervisor"],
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
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-[12px] bg-brand-900 ring-1 ring-brand-900/10"
      >
        <Image
          alt=""
          className="h-6 w-[22px] object-contain"
          data-app-preloader-target=""
          height={968}
          src="/logo.png"
          width={855}
        />
      </span>
      <div className="min-w-0 whitespace-nowrap text-[15px] font-medium leading-[1.05] tracking-[-0.02em] font-display">
        <p className="text-ink">
          Nexus
        </p>
        <p className="text-brand-700">
          CallBridge
        </p>
      </div>
    </div>
  );
}

export default function DashboardShell({
  children,
  headerActions,
  isSigningOut,
  notificationCount,
  onSignOut,
  user,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const [sidebarTooltip, setSidebarTooltip] = useState<{
    label: string;
    top: number;
    badge?: string;
  } | null>(null);
  const isAgentDetailsPage = pathname.startsWith("/dashboard/agents/");
  const isCustomerPage = pathname.startsWith("/dashboard/customers");
  const isCustomerNewPage = pathname === "/dashboard/customers/new";
  const isCallPage = pathname.startsWith("/dashboard/calls");
  const isCallNewPage = pathname === "/dashboard/calls/new";
  const isCallHistoryPage = pathname === "/dashboard/calls/history";
  const isNotificationPage = pathname === "/dashboard/notifications";
  const isCallDetailsPage =
    isCallPage &&
    !isCallNewPage &&
    !isCallHistoryPage &&
    pathname !== "/dashboard/calls";
  const isCustomerDetailsPage =
    isCustomerPage && !isCustomerNewPage && pathname !== "/dashboard/customers";
  const visibleNavigation = navigation.filter((item) =>
    item.roles.includes(user.role),
  );
  const userInitials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const currentPage =
    visibleNavigation.find((item) => item.href === pathname)?.label ??
    (isAgentDetailsPage
      ? "Agent details"
      : isCustomerNewPage
        ? "New customer"
        : isCallNewPage
          ? "Log a call"
          : isCallHistoryPage
            ? "Call history"
            : isCallDetailsPage
              ? "Call details"
              : isCustomerDetailsPage
                ? "Customer profile"
                : isNotificationPage
                  ? "Notifications"
                  : "Dashboard");

  function showSidebarTooltip(
    label: string,
    target: HTMLElement,
    badge?: string,
  ) {
    const bounds = target.getBoundingClientRect();
    setSidebarTooltip({
      label,
      top: bounds.top + bounds.height / 2,
      badge,
    });
  }

  useEffect(() => {
    if (!mobileNavigationOpen) return;

    const previousOverflow = document.body.style.overflow;
    const desktopMedia = window.matchMedia("(min-width: 1024px)");
    const menuButton = mobileMenuButtonRef.current;
    document.body.style.overflow = "hidden";

    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setMobileNavigationOpen(false);
    }

    function handleKeyboard(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNavigationOpen(false);
        return;
      }

      if (event.key !== "Tab" || !mobileDrawerRef.current) return;
      const focusable = Array.from(
        mobileDrawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("inert"));
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    const focusFrame = window.requestAnimationFrame(() => {
      mobileDrawerRef.current
        ?.querySelector<HTMLButtonElement>('button[aria-label="Close navigation menu"]')
        ?.focus();
    });
    desktopMedia.addEventListener("change", closeOnDesktop);
    window.addEventListener("keydown", handleKeyboard);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      desktopMedia.removeEventListener("change", closeOnDesktop);
      window.removeEventListener("keydown", handleKeyboard);
      document.body.style.overflow = previousOverflow;
      menuButton?.focus();
    };
  }, [mobileNavigationOpen]);

  function renderNavigation(compact = false) {
    return (
      <nav
        aria-label={`${user.role} navigation`}
        className={compact ? "space-y-1.5" : "space-y-1"}
      >
        {visibleNavigation.map(({ href, icon: Icon, label }) => {
          const isActive =
            pathname === href ||
            (href === "/dashboard/agents" &&
              pathname.startsWith(`${href}/`)) ||
            (href === "/dashboard/customers" && isCustomerPage) ||
            (href === "/dashboard/calls" && isCallPage);

          return (
            <Link
              key={href}
              aria-current={isActive ? "page" : undefined}
              aria-describedby={
                compact && sidebarTooltip?.label === label
                  ? "collapsed-sidebar-tooltip"
                  : undefined
              }
              aria-label={
                label === "Notifications" && notificationCount
                  ? `${label}, ${notificationCount} unread`
                  : label
              }
              className={
                compact
                  ? `group relative mx-auto flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
                      isActive
                        ? "bg-brand-100 text-brand-900"
                        : "text-text-2 hover:bg-brand-50 hover:text-ink"
                    }`
                  : `relative flex h-10 items-center gap-2.5 rounded-[10px] px-[14px] font-sans text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
                        isActive
                          ? "bg-brand-100 text-brand-900 before:absolute before:-left-3 before:top-1/2 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded-r-full before:bg-brand-700"
                          : "text-text-2 hover:bg-brand-50 hover:text-ink"
                      }`
              }
              href={href}
              onBlur={() => {
                if (compact) setSidebarTooltip(null);
              }}
              onClick={() => {
                setMobileNavigationOpen(false);
                setSidebarTooltip(null);
              }}
              onFocus={(event) => {
                if (compact) {
                  showSidebarTooltip(
                    label,
                    event.currentTarget,
                    label === "Notifications" && notificationCount
                      ? String(notificationCount > 99 ? "99+" : notificationCount)
                      : undefined,
                  );
                }
              }}
              onPointerEnter={(event) => {
                if (compact) {
                  showSidebarTooltip(
                    label,
                    event.currentTarget,
                    label === "Notifications" && notificationCount
                      ? String(notificationCount > 99 ? "99+" : notificationCount)
                      : undefined,
                  );
                }
              }}
              onPointerLeave={() => {
                if (compact) setSidebarTooltip(null);
              }}
            >
              <Icon
                aria-hidden="true"
                className={compact ? "h-[18px] w-[18px]" : "h-4 w-4"}
              />
              <span className={compact ? "sr-only" : undefined}>{label}</span>
              {label === "Notifications" &&
                typeof notificationCount === "number" &&
                notificationCount > 0 && (
                  <span
                    className={
                      compact
                        ? "absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-accent-coral px-1 text-xs font-medium text-white"
                        : "ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-accent-coral px-1 text-xs font-medium text-white"
                    }
                  >
                    {notificationCount > 99 ? "99+" : notificationCount}
                  </span>
                )}
            </Link>
          );
        })}
      </nav>
    );
  }

  function signOut() {
    window.dispatchEvent(new Event("nexus:voice-signout"));
    onSignOut();
  }

  return (
    <div className="relative isolate min-h-screen bg-transparent text-ink">
      <aside
        aria-label={`${user.role} sidebar`}
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-page py-3 transition-[width] duration-300 ease-in-out lg:flex ${
          sidebarCollapsed ? "w-[72px]" : "w-[218px]"
        }`}
      >
        <div
          className={`relative flex shrink-0 ${
            sidebarCollapsed
              ? "items-center justify-center px-2"
              : "items-center px-4"
          }`}
        >
          <Link
            aria-label="Nexus CallBridge dashboard"
            aria-describedby={
              sidebarCollapsed &&
              sidebarTooltip?.label === "Nexus CallBridge"
                ? "collapsed-sidebar-tooltip"
                : undefined
            }
            className="flex min-w-0 items-center justify-center"
            href="/dashboard"
            onBlur={() => {
              if (sidebarCollapsed) setSidebarTooltip(null);
            }}
            onFocus={(event) => {
              if (sidebarCollapsed) {
                showSidebarTooltip("Nexus CallBridge", event.currentTarget);
              }
            }}
            onPointerEnter={(event) => {
              if (sidebarCollapsed) {
                showSidebarTooltip("Nexus CallBridge", event.currentTarget);
              }
            }}
            onPointerLeave={() => {
              if (sidebarCollapsed) setSidebarTooltip(null);
            }}
          >
            {sidebarCollapsed ? (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[12px] bg-brand-900 ring-1 ring-brand-900/10">
                <Image
                  alt=""
                  className="h-6 w-[22px] object-contain"
                  data-app-preloader-target=""
                  height={968}
                  src="/logo.png"
                  width={855}
                />
              </span>
            ) : (
              <Brand />
            )}
          </Link>
          <button
            aria-controls="desktop-dashboard-navigation"
            aria-describedby={
              sidebarCollapsed &&
              sidebarTooltip?.label === "Expand sidebar"
                ? "collapsed-sidebar-tooltip"
                : undefined
            }
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="absolute -right-3 top-1/2 z-10 grid h-7 w-7 shrink-0 -translate-y-1/2 place-items-center rounded-full border border-border bg-surface text-muted transition-colors hover:bg-brand-50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            onClick={() => {
              setSidebarTooltip(null);
              setSidebarCollapsed((collapsed) => !collapsed);
            }}
            onBlur={() => {
              if (sidebarCollapsed) setSidebarTooltip(null);
            }}
            onFocus={(event) => {
              if (sidebarCollapsed) {
                showSidebarTooltip("Expand sidebar", event.currentTarget);
              }
            }}
            onPointerEnter={(event) => {
              if (sidebarCollapsed) {
                showSidebarTooltip("Expand sidebar", event.currentTarget);
              }
            }}
            onPointerLeave={() => {
              if (sidebarCollapsed) setSidebarTooltip(null);
            }}
            type="button"
          >
            {sidebarCollapsed ? (
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-3">
          {!sidebarCollapsed && (
            <p className="mb-2 px-2.5 text-[11px] font-medium text-muted">
              Workspace
            </p>
          )}
          <div id="desktop-dashboard-navigation">
            {renderNavigation(sidebarCollapsed)}
          </div>
        </div>

        {sidebarCollapsed && sidebarTooltip && (
          <div
            className="pointer-events-none fixed left-[80px] z-[70] flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-[12px] border border-border bg-surface px-3 py-2 text-[13px] font-medium text-text shadow-[0_18px_40px_-18px_rgba(5,54,33,.20)]"
            id="collapsed-sidebar-tooltip"
            role="tooltip"
            style={{ top: sidebarTooltip.top }}
          >
            <span>{sidebarTooltip.label}</span>
            {sidebarTooltip.badge && (
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-accent-coral px-1 text-xs font-medium text-white">
                {sidebarTooltip.badge}
              </span>
            )}
          </div>
        )}

        <div
          className={`mt-auto border-t border-border ${
            sidebarCollapsed
              ? "flex flex-col items-center gap-2 border-t-0 px-2 pt-3"
              : "px-3 py-3"
          }`}
        >
          {sidebarCollapsed ? (
            <>
              <Link
                aria-label={`${user.name} profile`}
                aria-describedby={
                  sidebarTooltip?.label === "Profile"
                    ? "collapsed-sidebar-tooltip"
                    : undefined
                }
                className="grid h-10 w-10 place-items-center rounded-full bg-brand-100 text-[11px] font-medium text-brand-900 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                href="/dashboard/profile"
                onBlur={() => setSidebarTooltip(null)}
                onFocus={(event) => {
                  showSidebarTooltip("Profile", event.currentTarget);
                }}
                onPointerEnter={(event) => {
                  showSidebarTooltip("Profile", event.currentTarget);
                }}
                onPointerLeave={() => setSidebarTooltip(null)}
              >
                {userInitials}
              </Link>
              <button
                aria-label={isSigningOut ? "Signing out" : "Sign out"}
                aria-describedby={
                  sidebarTooltip?.label ===
                  (isSigningOut ? "Signing out..." : "Sign out")
                    ? "collapsed-sidebar-tooltip"
                    : undefined
                }
                className="grid h-10 w-10 place-items-center rounded-[10px] text-text-2 transition-colors hover:bg-brand-50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={isSigningOut}
                onClick={signOut}
                onBlur={() => setSidebarTooltip(null)}
                onFocus={(event) => {
                  showSidebarTooltip(
                    isSigningOut ? "Signing out..." : "Sign out",
                    event.currentTarget,
                  );
                }}
                onPointerEnter={(event) => {
                  showSidebarTooltip(
                    isSigningOut ? "Signing out..." : "Sign out",
                    event.currentTarget,
                  );
                }}
                onPointerLeave={() => setSidebarTooltip(null)}
                type="button"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
              </button>
            </>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <Link
                aria-label={`${user.name} profile`}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                href="/dashboard/profile"
              >
                <span
                  aria-hidden="true"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 text-[11px] font-medium text-brand-900"
                >
                  {userInitials}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium leading-5 text-ink">
                    {user.name}
                  </span>
                  <span className="block truncate text-xs leading-4 text-muted">
                    {user.email}
                  </span>
                </span>
              </Link>
              <button
                aria-label={isSigningOut ? "Signing out" : "Sign out"}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-text-2 transition-colors hover:bg-brand-50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
                disabled={isSigningOut}
                onClick={signOut}
                type="button"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          )}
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
          className={`absolute inset-0 bg-ink/35 transition-opacity ${
            mobileNavigationOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setMobileNavigationOpen(false)}
          tabIndex={mobileNavigationOpen ? 0 : -1}
          type="button"
        />
        <aside
          aria-label={`${user.role} navigation menu`}
          className={`absolute inset-y-0 left-0 flex w-[min(18rem,calc(100vw-3rem))] flex-col border-r border-border bg-page shadow-[0_18px_40px_-18px_rgba(5,54,33,.20)] transition-transform ${
            mobileNavigationOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          id="mobile-dashboard-navigation"
          inert={!mobileNavigationOpen}
          ref={mobileDrawerRef}
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-5">
            <Brand />
            <button
              aria-label="Close navigation menu"
              className="rounded-[10px] p-2 text-text-2 hover:bg-brand-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              onClick={() => setMobileNavigationOpen(false)}
              type="button"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
            <p className="mb-3 px-3 text-[11px] font-medium text-muted">
              Workspace
            </p>
            {renderNavigation()}
          </div>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-border px-4 py-4">
            <Link
              aria-label={`${user.name} profile`}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              href="/dashboard/profile"
            >
              <span
                aria-hidden="true"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 text-[11px] font-medium text-brand-900"
              >
                {userInitials}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">
                  {user.name}
                </span>
                <span className="block truncate text-xs text-muted">
                  {user.email}
                </span>
              </span>
            </Link>
            <button
              aria-label={isSigningOut ? "Signing out" : "Sign out"}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-text-2 transition-colors hover:bg-brand-50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
              disabled={isSigningOut}
              onClick={signOut}
              title={isSigningOut ? "Signing out..." : "Sign out"}
              type="button"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </aside>
      </div>

      <div
        className={`relative z-10 min-h-screen transition-[padding] duration-300 ease-in-out ${
          sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-[218px]"
        }`}
      >
        <header className="sticky top-0 z-20 border-b border-border bg-page">
          <div className="mx-auto flex min-h-[60px] max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-7">
            <button
              aria-controls="mobile-dashboard-navigation"
              aria-expanded={mobileNavigationOpen}
              aria-label={
                mobileNavigationOpen ? "Close navigation menu" : "Open navigation menu"
              }
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-border text-text hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 lg:hidden"
              onClick={() =>
                setMobileNavigationOpen((isOpen) => !isOpen)
              }
              ref={mobileMenuButtonRef}
              type="button"
            >
              {mobileNavigationOpen ? (
                <X aria-hidden="true" className="h-5 w-5" />
              ) : (
                <Menu aria-hidden="true" className="h-5 w-5" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">
                {currentPage}
              </p>
              <p className="hidden text-xs text-muted sm:block">
                {user.role === "supervisor"
                  ? "Supervisor workspace"
                  : "Agent workspace"}
              </p>
            </div>

            {headerActions && (
              <div className="hidden shrink-0 items-center gap-2 lg:flex">
                {headerActions}
              </div>
            )}

            <NotificationCenter />
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-7">
          {pathname !== "/dashboard" && (
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex min-w-0 items-center gap-2 text-xs text-muted">
              {pathname === "/dashboard" ? (
                <li aria-current="page" className="truncate font-medium text-text">
                  Dashboard
                </li>
              ) : isAgentDetailsPage ? (
                <>
                  <li className="shrink-0">
                    <Link className="hover:text-ink" href="/dashboard">
                      Dashboard
                    </Link>
                  </li>
                  <li aria-hidden="true">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  <li className="shrink-0">
                    <Link
                      className="hover:text-ink"
                      href="/dashboard/agents"
                    >
                      Agents
                    </Link>
                  </li>
                  <li aria-hidden="true">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  <li
                    aria-current="page"
                    className="truncate font-medium text-text"
                  >
                    Agent details
                  </li>
                </>
              ) : isCallPage ? (
                <>
                  <li className="shrink-0">
                    <Link className="hover:text-ink" href="/dashboard">
                      Dashboard
                    </Link>
                  </li>
                  <li aria-hidden="true">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  {pathname === "/dashboard/calls" ? (
                    <li
                      aria-current="page"
                      className="truncate font-medium text-text"
                    >
                      Calls
                    </li>
                  ) : (
                    <>
                      <li className="shrink-0">
                        <Link
                          className="hover:text-ink"
                          href="/dashboard/calls"
                        >
                          Calls
                        </Link>
                      </li>
                      <li aria-hidden="true">
                        <ChevronRight className="h-3.5 w-3.5" />
                      </li>
                      <li
                        aria-current="page"
                        className="truncate font-medium text-text"
                      >
                        {currentPage}
                      </li>
                    </>
                  )}
                </>
              ) : isCustomerPage ? (
                <>
                  <li className="shrink-0">
                    <Link className="hover:text-ink" href="/dashboard">
                      Dashboard
                    </Link>
                  </li>
                  <li aria-hidden="true">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  {pathname === "/dashboard/customers" ? (
                    <li
                      aria-current="page"
                      className="truncate font-medium text-text"
                    >
                      Customers
                    </li>
                  ) : (
                    <>
                      <li className="shrink-0">
                        <Link
                          className="hover:text-ink"
                          href="/dashboard/customers"
                        >
                          Customers
                        </Link>
                      </li>
                      <li aria-hidden="true">
                        <ChevronRight className="h-3.5 w-3.5" />
                      </li>
                      <li
                        aria-current="page"
                        className="truncate font-medium text-text"
                      >
                        {currentPage}
                      </li>
                    </>
                  )}
                </>
              ) : (
                <>
                  <li className="shrink-0">
                    <Link
                      className="hover:text-ink"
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
                    className="truncate font-medium text-text"
                  >
                    {currentPage}
                  </li>
                </>
              )}
            </ol>
          </nav>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
