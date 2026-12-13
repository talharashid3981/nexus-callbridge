"use client";

import AnalyticsDashboard from "./analytics-dashboard";
import DashboardSessionPage from "../dashboard-session-page";

export default function AnalyticsPage() {
  return (
    <DashboardSessionPage
      render={(user) => <AnalyticsDashboard user={user} />}
    />
  );
}
