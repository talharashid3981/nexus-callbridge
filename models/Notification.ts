import { model, models, Schema, Types } from "mongoose";

export const notificationTypes = [
  "agent_invitation",
  "customer_assignment",
  "incoming_call",
  "missed_call",
  "call_completed",
  "call_status",
  "follow_up",
  "agent_offline",
  "system_alert",
] as const;

export type NotificationType = (typeof notificationTypes)[number];

export interface NotificationRecord {
  userId?: Types.ObjectId;
  recipientEmail?: string;
  type: NotificationType;
  title: string;
  message: string;
  href?: string;
  dedupeKey?: string;
  createdBy?: Types.ObjectId;
  readAt?: Date;
  createdAt?: Date;
}

const notificationSchema = new Schema<NotificationRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    recipientEmail: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    type: {
      type: String,
      enum: notificationTypes,
      required: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 120,
      required: true,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 1000,
      required: true,
    },
    href: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    dedupeKey: {
      type: String,
      trim: true,
      maxlength: 250,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    readAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

notificationSchema.pre("validate", function validateRecipient() {
  if (Boolean(this.userId) === Boolean(this.recipientEmail)) {
    this.invalidate(
      "userId",
      "A notification must have exactly one user or email recipient.",
    );
  }
});

notificationSchema.index({ userId: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index(
  { dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: "string" } },
  },
);
notificationSchema.index({ recipientEmail: 1, type: 1 });

const Notification =
  models.Notification ||
  model<NotificationRecord>("Notification", notificationSchema);

export default Notification;
