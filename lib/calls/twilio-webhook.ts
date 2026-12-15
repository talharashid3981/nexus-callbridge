import { createHash } from "node:crypto";
import { getTwilioVoiceConfig, getTwilioWebhookParameters, getTwilioWebhookUrl, TwilioVoiceProvider } from "@/lib/calls/providers/twilio";
import { connectToDatabase } from "@/lib/db/connect";
import TwilioWebhookEvent from "@/models/TwilioWebhookEvent";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function claimTwilioWebhookEvent(parameters: Record<string, string>) {
  const eventKey = createHash("sha256")
    .update(
      JSON.stringify(
        Object.entries(parameters).sort(([left], [right]) =>
          left.localeCompare(right),
        ),
      ),
    )
    .digest("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await connectToDatabase();
  try {
    const result = await TwilioWebhookEvent.updateOne(
      { eventKey },
      {
        $setOnInsert: {
          eventKey,
          expiresAt,
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
    return result.upsertedCount === 1;
  } catch (error) {
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

export async function readVerifiedTwilioWebhook(request: Request) {
  const config = getTwilioVoiceConfig();
  if (!config) return { status: "unconfigured" as const };

  const signature = request.headers.get("x-twilio-signature");
  if (!signature) return { status: "invalid" as const };

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return { status: "invalid" as const };
  }
  const parameters = getTwilioWebhookParameters(formData);
  if (!parameters) return { status: "invalid" as const };

  const provider = new TwilioVoiceProvider(config);
  const valid = provider.validateWebhook(
    signature,
    getTwilioWebhookUrl(config, request),
    parameters,
  );
  if (!valid) return { status: "invalid" as const };

  const claimed = await claimTwilioWebhookEvent(parameters);
  return claimed
    ? { status: "valid" as const, config, provider, parameters }
    : { status: "replay" as const };
}

export function twimlResponse(xml: string) {
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
