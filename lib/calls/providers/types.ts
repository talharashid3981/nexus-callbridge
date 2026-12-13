export interface VoiceProvider {
  readonly name: "twilio" | "mock";
  createAccessToken(identity: string): string;
  terminateCall(callSid: string): Promise<void>;
}
