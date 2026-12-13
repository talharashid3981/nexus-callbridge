import {
  getTwilioVoiceConfig,
  TwilioVoiceProvider,
} from "./twilio";
import type { VoiceProvider } from "./types";

export function getVoiceProvider(): VoiceProvider | null {
  const config = getTwilioVoiceConfig();
  return config ? new TwilioVoiceProvider(config) : null;
}
