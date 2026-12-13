import { model, models, Schema, Types } from "mongoose";

export interface CustomerNoteRecord {
  customerId: Types.ObjectId;
  createdBy: Types.ObjectId;
  authorName: string;
  body: string;
  createdAt?: Date;
}

const customerNoteSchema = new Schema<CustomerNoteRecord>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    authorName: {
      type: String,
      trim: true,
      required: true,
      maxlength: 120,
    },
    body: {
      type: String,
      trim: true,
      required: true,
      maxlength: 5000,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

customerNoteSchema.index({ customerId: 1, createdAt: -1, _id: -1 });

const CustomerNote =
  models.CustomerNote ||
  model<CustomerNoteRecord>("CustomerNote", customerNoteSchema);

export default CustomerNote;
