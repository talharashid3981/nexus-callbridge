import { model, models, Schema, Types } from "mongoose";

export const customerStatuses = [
  "New",
  "Active",
  "Inactive",
  "Follow-up Required",
] as const;

export type CustomerStatus = (typeof customerStatuses)[number];
export type CustomerCreationSource = "manual" | "inbound";

export interface CustomerRecord {
  fullName: string;
  email?: string;
  primaryPhone: string;
  alternatePhone?: string;
  company?: string;
  address?: string;
  status: CustomerStatus;
  assignedAgent?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  creationSource: CustomerCreationSource;
  isArchived: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const customerSchema = new Schema<CustomerRecord>(
  {
    fullName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    primaryPhone: {
      type: String,
      required: true,
      trim: true,
    },
    alternatePhone: {
      type: String,
      trim: true,
    },
    company: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    address: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: customerStatuses,
      default: "New",
      required: true,
    },
    assignedAgent: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    creationSource: {
      type: String,
      enum: ["manual", "inbound"],
      default: "manual",
      required: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  { timestamps: true },
);

customerSchema.index(
  { primaryPhone: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isArchived: false,
      primaryPhone: { $type: "string" },
    },
  },
);
customerSchema.index({ assignedAgent: 1, isArchived: 1, updatedAt: -1 });
customerSchema.index({ isArchived: 1, status: 1, updatedAt: -1 });

const Customer =
  models.Customer || model<CustomerRecord>("Customer", customerSchema);

export default Customer;
