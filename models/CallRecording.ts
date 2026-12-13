import { model, models, Schema, Types } from "mongoose";

export const callRecordingStatuses = [
  "in-progress",
  "completed",
  "absent",
  "deleted",
] as const;

export type CallRecordingStatus = (typeof callRecordingStatuses)[number];

export interface CallRecordingRecord {
  callId: Types.ObjectId;
  provider: "twilio";
  providerRecordingSid?: string;
  status: CallRecordingStatus;
  durationSeconds?: number;
  startedAt?: Date;
  completedAt?: Date;
  retentionPolicy: "indefinite";
  createdAt?: Date;
  updatedAt?: Date;
}

const callRecordingSchema = new Schema<CallRecordingRecord>(
  {
    callId: {
      type: Schema.Types.ObjectId,
      ref: "Call",
      required: true,
      unique: true,
    },
    provider: {
      type: String,
      enum: ["twilio"],
      required: true,
    },
    providerRecordingSid: {
      type: String,
      trim: true,
      match: /^RE[a-f\d]{32}$/i,
    },
    status: {
      type: String,
      enum: callRecordingStatuses,
      required: true,
    },
    durationSeconds: {
      type: Number,
      min: 0,
    },
    startedAt: Date,
    completedAt: Date,
    retentionPolicy: {
      type: String,
      enum: ["indefinite"],
      default: "indefinite",
      required: true,
    },
  },
  { timestamps: true },
);

callRecordingSchema.index({ providerRecordingSid: 1 }, { sparse: true, unique: true });
callRecordingSchema.index({ status: 1, createdAt: -1 });

const CallRecording =
  models.CallRecording ||
  model<CallRecordingRecord>("CallRecording", callRecordingSchema);

export default CallRecording;
