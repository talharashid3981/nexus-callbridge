import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { readVerifiedTwilioWebhook, twimlResponse } from "@/lib/calls/twilio-webhook";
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
    return twimlResponse("<Response/>");
  }

  await connectToDatabase();
  const call = await updateTwilioCallStatus(webhook.parameters, "dial");
  const response = webhook.provider.createVoiceResponse();
  if (
    call &&
    (call.status === "Missed" || call.status === "Busy" || call.status === "Failed")
  ) {
    response.say(
      call.status === "Busy"
        ? "The agent is currently busy."
        : "We are unable to connect your call.",
    );
  }
  response.hangup();
  return twimlResponse(response.toString());
}
