"use client";

import SupervisorDashboard from "../supervisor-dashboard";
import DashboardSessionPage from "../dashboard-session-page";

export default function AgentsPage() {
  return (
    <DashboardSessionPage
      requiredRole="supervisor"
      render={(user) => <SupervisorDashboard user={user} />}
    />
  );
}
