"use client";

import AgentDashboard from "../agent-dashboard";
import DashboardSessionPage from "../dashboard-session-page";

export default function ProfilePage() {
  return (
    <DashboardSessionPage render={(user) => <AgentDashboard user={user} />} />
  );
}
