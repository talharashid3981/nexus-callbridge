import { model, models, Schema } from "mongoose";

export interface RateLimitRecord {
  key: string;
  blockedUntil: Date;
  expiresAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const rateLimitSchema = new Schema<RateLimitRecord>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    blockedUntil: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true },
);

rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RateLimit =
  models.RateLimit || model<RateLimitRecord>("RateLimit", rateLimitSchema);

export default RateLimit;
