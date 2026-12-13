import { model, models, Schema, Types } from "mongoose";

export const agentActivityActions = [
  "account_created",
  "profile_updated",
  "account_activated",
  "account_deactivated",
  "availability_changed",
] as const;

export type AgentActivityAction = (typeof agentActivityActions)[number];

export interface AgentActivityRecord {
  agentId: Types.ObjectId;
  actorId: Types.ObjectId;
  actorName: string;
  action: AgentActivityAction;
  previousValue?: string;
  newValue?: string;
  createdAt?: Date;
}

const agentActivitySchema = new Schema<AgentActivityRecord>(
  {
    agentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      enum: agentActivityActions,
      required: true,
    },
    previousValue: {
      type: String,
    },
    newValue: {
      type: String,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

agentActivitySchema.index({ agentId: 1, createdAt: -1 });
agentActivitySchema.index({ createdAt: -1 });

const AgentActivity =
  models.AgentActivity ||
  model<AgentActivityRecord>("AgentActivity", agentActivitySchema);

export default AgentActivity;
