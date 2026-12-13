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
  title: "Nexus CallBridge",
  description: "Secure workspace for CallBridge agents and supervisors",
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
