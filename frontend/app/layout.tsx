import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-arabic";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Shell } from "@/components/layout/shell";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://travolgo-recover.vercel.app").replace(/\/$/, "");
const TITLE = "TravolGo Recover: turn abandoned WhatsApp chats into recovered bookings";
const DESC = "Claude + rules autopsy every abandoned WhatsApp booking chat (root cause, drop turn, verbatim evidence, lost MAD), then an agent drafts a capped win-back offer a human approves. 625,352 MAD recoverable on synthetic data.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: TITLE, template: "%s · TravolGo Recover" },
  description: DESC,
  applicationName: "TravolGo Recover",
  keywords: ["TravolGo", "WhatsApp", "hotel booking", "Claude", "conversation intelligence", "win-back", "Morocco"],
  openGraph: { type: "website", url: SITE, siteName: "TravolGo Recover", title: TITLE, description: DESC, locale: "en_US" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#08080a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg font-sans text-fg antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
