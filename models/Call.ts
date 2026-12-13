import mongoose, { model, models, Schema, Types } from "mongoose";
import {
  callDirections,
  callStatuses,
  callOutcomes,
  callDispositions,
  type CallDirection,
  type CallDisposition,
  type CallOutcome,
  type CallStatus,
} from "@/lib/calls/constants";

export {
  activeCallStatuses,
  callDirections,
  callStatuses,
  manualCallStatuses,
  callOutcomes,
  callDispositions,
} from "@/lib/calls/constants";
export type {
  CallDirection,
  CallDisposition,
  CallOutcome,
  CallStatus,
  ManualCallStatus,
} from "@/lib/calls/constants";

export interface CallRecord {
  customerId?: Types.ObjectId;
  agentId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  direction: CallDirection;
  callerNumber: string;
  receiverNumber: string;
  status: CallStatus;
  durationSeconds: number;
  startedAt?: Date;
  answeredAt?: Date;
  endedAt?: Date;
  missedAt?: Date;
  rejectedAt?: Date;
  failureReason?: string;
  notes?: string;
  callRegarding?: string;
  callOutcome?: CallOutcome;
  disposition?: CallDisposition;
  followUpRequired: boolean;
  followUpAt?: Date;
  followUpNotifiedAt?: Date;
  customerFeedback?: string;
  source: "manual" | "provider";
  provider?: string;
  externalCallId?: string;
  providerLegCallId?: string;
  dialedNumber?: string;
  recordingUrl?: string;
  recordingSid?: string;
  routingClaimed?: boolean;
  routingClaimedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const callSchema = new Schema<CallRecord>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    agentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    direction: {
      type: String,
      enum: callDirections,
      required: true,
    },
    callerNumber: {
      type: String,
      required: true,
      trim: true,
    },
    receiverNumber: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: callStatuses,
      default: "Initiated",
      required: true,
    },
    durationSeconds: {
      type: Number,
      min: 0,
      default: 0,
      required: true,
    },
    startedAt: Date,
    answeredAt: Date,
    endedAt: Date,
    missedAt: Date,
    rejectedAt: Date,
    failureReason: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 5000,
    },
    callRegarding: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    callOutcome: {
      type: String,
      enum: callOutcomes,
    },
    disposition: {
      type: String,
      enum: callDispositions,
    },
    followUpRequired: {
      type: Boolean,
      default: false,
      required: true,
    },
    followUpAt: Date,
    followUpNotifiedAt: Date,
    customerFeedback: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    source: {
      type: String,
      enum: ["manual", "provider"],
      default: "manual",
      required: true,
    },
    provider: {
      type: String,
      trim: true,
      maxlength: 50,
    },
    externalCallId: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    providerLegCallId: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    dialedNumber: {
      type: String,
      trim: true,
      maxlength: 40,
    },
    recordingUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
    },
    recordingSid: {
      type: String,
      trim: true,
      maxlength: 64,
    },
    routingClaimed: {
      type: Boolean,
      default: false,
      select: false,
    },
    routingClaimedAt: {
      type: Date,
      select: false,
    },
  },
  { timestamps: true },
);

callSchema.index(
  { provider: 1, externalCallId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      provider: { $type: "string" },
      externalCallId: { $type: "string" },
    },
  },
);
callSchema.index({ customerId: 1, startedAt: -1, createdAt: -1 });
callSchema.index({ agentId: 1, startedAt: -1, createdAt: -1 });
callSchema.index({ provider: 1, providerLegCallId: 1 });
callSchema.index({ status: 1, startedAt: -1, createdAt: -1 });
callSchema.index({ direction: 1, startedAt: -1, createdAt: -1 });
callSchema.index({ createdAt: -1 });
callSchema.index({ followUpRequired: 1, followUpAt: 1 });

const cachedCallModel = models.Call;
const cachedSourceEnum = cachedCallModel?.schema.path("source")?.options.enum;
if (cachedCallModel && (
  (Array.isArray(cachedSourceEnum) && cachedSourceEnum.includes("simulation")) ||
  cachedCallModel.schema.path("practiceTranscript")
)) {
  mongoose.deleteModel("Call");
}

const Call = models.Call || model<CallRecord>("Call", callSchema);

export default Call;
