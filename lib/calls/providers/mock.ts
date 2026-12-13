import type { VoiceProvider } from "./types";

export class MockVoiceProvider implements VoiceProvider {
  readonly name = "mock" as const;

  createAccessToken(identity: string) {
    return `mock.${identity}`;
  }

  async terminateCall(callSid: string) {
    void callSid;
  }
}
