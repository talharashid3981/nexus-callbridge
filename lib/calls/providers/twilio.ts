import twilio, { twiml } from "twilio";
import type { VoiceProvider } from "./types";

export interface TwilioVoiceConfig {
  accountSid: string;
  authToken: string;
  apiKeySid: string;
  apiKeySecret: string;
  twimlAppSid: string;
  phoneNumber: string;
  webhookBaseUrl: string;
  recordCalls: boolean;
}

export function getTwilioVoiceConfig(): TwilioVoiceConfig | null {
  const {
    TWILIO_ACCOUNT_SID: accountSid,
    TWILIO_AUTH_TOKEN: authToken,
    TWILIO_API_KEY_SID: apiKeySid,
    TWILIO_API_KEY_SECRET: apiKeySecret,
    TWILIO_TWIML_APP_SID: twimlAppSid,
    TWILIO_PHONE_NUMBER: phoneNumber,
    TWILIO_WEBHOOK_BASE_URL: webhookBaseUrl,
  } = process.env;

  if (
    !accountSid ||
    !authToken ||
    !apiKeySid ||
    !apiKeySecret ||
    !twimlAppSid ||
    !phoneNumber ||
    !webhookBaseUrl
  ) {
    return null;
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(webhookBaseUrl);
  } catch {
    return null;
  }
  if (
    (baseUrl.protocol !== "https:" && baseUrl.protocol !== "http:") ||
    baseUrl.pathname !== "/" ||
    baseUrl.search ||
    baseUrl.hash ||
    (process.env.NODE_ENV === "production" && baseUrl.protocol !== "https:")
  ) {
    return null;
  }
  if (
    !/^AC[a-f\d]{32}$/i.test(accountSid) ||
    !/^SK[a-f\d]{32}$/i.test(apiKeySid) ||
    !/^AP[a-f\d]{32}$/i.test(twimlAppSid) ||
    !/^\+[1-9]\d{6,14}$/.test(phoneNumber)
  ) {
    return null;
  }

  return {
    accountSid,
    authToken,
    apiKeySid,
    apiKeySecret,
    twimlAppSid,
    phoneNumber,
    webhookBaseUrl: baseUrl.origin,
    recordCalls: process.env.TWILIO_RECORD_CALLS !== "false",
  };
}

export function getTwilioWebhookUrl(config: TwilioVoiceConfig, request: Request) {
  const requestUrl = new URL(request.url);
  return new URL(`${requestUrl.pathname}${requestUrl.search}`, config.webhookBaseUrl)
    .toString();
}

export function getTwilioWebhookParameters(formData: FormData) {
  const parameters: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || Object.hasOwn(parameters, key)) {
      return null;
    }
    parameters[key] = value;
  }
  return parameters;
}

export class TwilioVoiceProvider implements VoiceProvider {
  readonly name = "twilio" as const;

  constructor(private readonly config: TwilioVoiceConfig) {}

  createAccessToken(identity: string) {
    const token = new twilio.jwt.AccessToken(
      this.config.accountSid,
      this.config.apiKeySid,
      this.config.apiKeySecret,
      { identity, ttl: 3600 },
    );
    token.addGrant(
      new twilio.jwt.AccessToken.VoiceGrant({
        outgoingApplicationSid: this.config.twimlAppSid,
        incomingAllow: true,
      }),
    );
    return token.toJwt();
  }

  validateWebhook(
    signature: string,
    url: string,
    parameters: Record<string, string>,
  ) {
    return twilio.validateRequest(
      this.config.authToken,
      signature,
      url,
      parameters,
    );
  }

  async terminateCall(callSid: string) {
    const client = twilio(this.config.accountSid, this.config.authToken);
    await client.calls(callSid).update({ status: "completed" });
  }

  createVoiceResponse() {
    return new twiml.VoiceResponse();
  }
}
