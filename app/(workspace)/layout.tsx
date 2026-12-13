import Background from "@/components/background";
import VoiceCallWidget from "@/components/voice-call-widget";
import RealtimeProvider from "@/components/realtime-provider";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RealtimeProvider>
      <div className="relative isolate min-h-screen bg-app-bg">
        <Background />
        <div className="relative z-10 min-h-screen">
          {children}
          <VoiceCallWidget />
        </div>
      </div>
    </RealtimeProvider>
  );
}
