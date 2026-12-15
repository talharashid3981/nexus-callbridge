import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { readVerifiedTwilioWebhook } from "@/lib/calls/twilio-webhook";
import { updateTwilioCallStatus } from "@/lib/calls/twilio-status";

export async function POST(request: Request) {
  const webhook = await readVerifiedTwilioWebhook(request);
  if (webhook.status === "unconfigured") {
    return NextResponse.json(
      { message: "Twilio Voice is not configured on the server" },
      { status: 503 },
    );
  }
  if (webhook.status === "invalid") {
    return NextResponse.json({ message: "Invalid Twilio signature" }, { status: 403 });
  }
  if (webhook.status === "replay") {
    return new Response(null, { status: 204 });
  }

  await connectToDatabase();
  await updateTwilioCallStatus(webhook.parameters, "status");
  return new Response(null, { status: 204 });
}
