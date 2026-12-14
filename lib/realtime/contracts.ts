import type { NotificationType } from "@/models/Notification";

export interface RealtimeNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  href: string | null;
  createdAt: string;
}
