import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import AppPreloader from "@/components/app-preloader";
import ToastProvider from "@/components/toast-provider";
import "./globals.css";

const poppins = Poppins({
  weight: ["500", "700"],
  variable: "--font-poppins",
  subsets: ["latin"],
});

const inter = Inter({
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Nexus CallBridge",
    template: "%s | Nexus CallBridge",
  },
  applicationName: "Nexus CallBridge",
  description:
    "Secure call management workspace for agents and supervisors.",
  keywords: [
    "call management",
    "customer support",
    "Twilio",
    "agent workspace",
  ],
  authors: [{ name: "Nexus CallBridge" }],
  creator: "Nexus CallBridge",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/logo.png", type: "image/png" },
    ],
    apple: [{ url: "/logo.png", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "Nexus CallBridge",
    description:
      "Secure call management workspace for agents and supervisors.",
    siteName: "Nexus CallBridge",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Nexus CallBridge",
    description:
      "Secure call management workspace for agents and supervisors.",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-app-bg font-sans text-text">
        <AppPreloader>
          <ToastProvider>{children}</ToastProvider>
        </AppPreloader>
      </body>
    </html>
  );
}
