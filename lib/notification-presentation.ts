import {
  AlertCircle,
  Bell,
  Check,
  Clock3,
  Phone,
  PhoneMissed,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NotificationType } from "@/models/Notification";

const notificationAppearances: Record<
  NotificationType,
  { icon: LucideIcon; tone: string }
> = {
  agent_invitation: {
    icon: UserPlus,
    tone: "bg-status-break-bg text-status-break-text",
  },
  customer_assignment: {
    icon: Users,
    tone: "bg-status-break-bg text-status-break-text",
  },
  incoming_call: {
    icon: Phone,
    tone: "bg-status-on-call-bg text-status-on-call-text",
  },
  missed_call: {
    icon: PhoneMissed,
    tone: "bg-status-missed-bg text-status-missed-text",
  },
  call_completed: {
    icon: Check,
    tone: "bg-status-available-bg text-status-available-text",
  },
  call_status: {
    icon: Phone,
    tone: "bg-status-on-call-bg text-status-on-call-text",
  },
  follow_up: {
    icon: Clock3,
    tone: "bg-status-busy-bg text-status-busy-text",
  },
  agent_offline: {
    icon: AlertCircle,
    tone: "bg-status-offline-bg text-status-offline-text",
  },
  system_alert: {
    icon: Bell,
    tone: "bg-status-on-call-bg text-status-on-call-text",
  },
};

export function getNotificationAppearance(type: NotificationType) {
  return notificationAppearances[type];
}

export function formatNotificationTime(value: string) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return value;

  const elapsedMinutes = Math.max(
    0,
    Math.floor((Date.now() - timestamp) / 60_000),
  );
  if (elapsedMinutes < 1) return "Just now";
  if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`;
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours} hr ago`;
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays === 1) return "Yesterday";
  if (elapsedDays < 7) return `${elapsedDays} days ago`;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
