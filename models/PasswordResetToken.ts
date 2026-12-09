import { model, models, Schema, Types } from "mongoose";

export interface PasswordResetTokenRecord {
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const passwordResetTokenSchema = new Schema<PasswordResetTokenRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
    },
  },
  { timestamps: true },
);

passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
passwordResetTokenSchema.index({ userId: 1 });

const PasswordResetToken =
  models.PasswordResetToken ||
  model<PasswordResetTokenRecord>("PasswordResetToken", passwordResetTokenSchema);

export default PasswordResetToken;
