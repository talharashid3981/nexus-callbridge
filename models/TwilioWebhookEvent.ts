import { model, models, Schema } from "mongoose";

export interface TwilioWebhookEventRecord {
  eventKey: string;
  expiresAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const twilioWebhookEventSchema = new Schema<TwilioWebhookEventRecord>(
  {
    eventKey: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true },
);

twilioWebhookEventSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 },
);

const TwilioWebhookEvent =
  models.TwilioWebhookEvent ||
  model<TwilioWebhookEventRecord>(
    "TwilioWebhookEvent",
    twilioWebhookEventSchema,
  );

export default TwilioWebhookEvent;
