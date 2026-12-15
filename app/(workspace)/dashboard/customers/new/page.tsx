"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import CustomerCreateForm from "@/components/customer-create-form";
import DashboardSessionPage, {
  type DashboardUser,
} from "../../dashboard-session-page";
import DashboardShell from "../../dashboard-shell";
import { useToastState } from "@/components/use-toast-state";

function NewCustomerContent({ user }: { user: DashboardUser }) {
  const router = useRouter();
  const [logoutPending, setLogoutPending] = useState(false);
  const [, setError] = useToastState("error");

  async function logout() {
    setLogoutPending(true);
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      router.replace("/login");
      router.refresh();
    } catch (logoutError) {
      setError(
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
      <div className="space-y-4">
        <Link
          className="inline-flex h-10 items-center gap-1.5 font-sans text-[14px] font-medium text-text-2 transition hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          href="/dashboard/customers"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to customers
        </Link>
        <div>
          <h1 className="text-[27px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">
            Add customer
          </h1>
          <p className="mt-1 text-[13px] leading-[1.5] text-text-2">
            Add a customer record and validate their primary phone number.
          </p>
        </div>
        <CustomerCreateForm
          onCancel={() => router.push("/dashboard/customers")}
          onCreated={(customerId) =>
            router.push(`/dashboard/customers/${customerId}`)
          }
          user={user}
        />
      </div>
    </DashboardShell>
  );
}

export default function NewCustomerPage() {
  return (
    <DashboardSessionPage
      render={(user) => <NewCustomerContent user={user} />}
    />
  );
}
