import Background from "@/components/background";
import WorkspaceLoader from "@/components/workspace-loader";

export default function Loading() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-app-bg">
      <Background />
      <WorkspaceLoader
        className="relative z-10 min-h-screen"
        label="Loading Nexus CallBridge"
      />
    </main>
  );
}
