import { getTwilioVoiceConfig, getTwilioWebhookParameters, getTwilioWebhookUrl, TwilioVoiceProvider } from "@/lib/calls/providers/twilio";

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
  return valid
    ? { status: "valid" as const, config, provider, parameters }
    : { status: "invalid" as const };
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
