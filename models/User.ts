import { model, models, Schema, Types } from "mongoose";

export type UserRole = "supervisor" | "agent";
export const agentAvailabilityStatuses = [
  "Available",
  "On Call",
  "Busy",
  "Break",
  "Offline",
] as const;
export type AgentAvailabilityStatus =
  (typeof agentAvailabilityStatuses)[number];

export interface UserRecord {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  availabilityStatus?: AgentAvailabilityStatus;
  availabilityUpdatedAt?: Date;
  realtimeLastSeenAt?: Date;
  voiceDeviceRegisteredAt?: Date;
  activeCallId?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const userSchema = new Schema<UserRecord>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ["supervisor", "agent"],
      default: "agent",
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    availabilityStatus: {
      type: String,
      enum: agentAvailabilityStatuses,
      default: "Offline",
      required: true,
    },
    availabilityUpdatedAt: {
      type: Date,
    },
    realtimeLastSeenAt: {
      type: Date,
    },
    voiceDeviceRegisteredAt: {
      type: Date,
    },
    activeCallId: {
      type: Schema.Types.ObjectId,
      ref: "Call",
      default: null,
    },
  },
  { timestamps: true },
);

userSchema.index({
  role: 1,
  isActive: 1,
  availabilityStatus: 1,
  activeCallId: 1,
  voiceDeviceRegisteredAt: 1,
});

const User = models.User || model<UserRecord>("User", userSchema);

export default User;
