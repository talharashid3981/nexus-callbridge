import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { readVerifiedTwilioWebhook } from "@/lib/calls/twilio-webhook";
import { updateTwilioRecording } from "@/lib/calls/twilio-status";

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
  const updated = await updateTwilioRecording(webhook.parameters);
  return new Response(null, { status: updated ? 204 : 404 });
}
