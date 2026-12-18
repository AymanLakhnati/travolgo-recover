import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-arabic";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Shell } from "@/components/layout/shell";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://travolgo-recover.vercel.app").replace(/\/$/, "");
const TITLE = "TravolGo Recover: why real booking dialogues never book, and how to win them back";
const DESC = "Claude + rules autopsy 132 real MultiWOZ 2.2 hotel-booking dialogues: why 42 never booked (root cause, drop turn, verbatim evidence, value at stake in AED), booking-state accuracy against gold labels, and an agent that drafts a capped win-back a human approves. 8,190 AED recoverable of 21,855 AED at stake (assumed rates).";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: TITLE, template: "%s · TravolGo Recover" },
  description: DESC,
  applicationName: "TravolGo Recover",
  keywords: ["TravolGo", "MultiWOZ", "hotel booking", "Claude", "conversation intelligence", "win-back", "dialogue state tracking", "UAE"],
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
