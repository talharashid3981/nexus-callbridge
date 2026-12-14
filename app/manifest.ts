import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nexus CallBridge",
    short_name: "CallBridge",
    description:
      "Secure call management workspace for agents and supervisors.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#eef3f1",
    theme_color: "#0b2f2a",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
