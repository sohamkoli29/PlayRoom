import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

const description = "Pick a game, share a code, and play with friends live on camera. Free, in the browser.";

// Absolute URLs for the share image: the Vercel production domain, else localhost.
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "PlayRoom · Multiplayer games with friends", template: "%s" },
  description,
  applicationName: "PlayRoom",
  openGraph: { type: "website", siteName: "PlayRoom", title: "PlayRoom", description },
  twitter: { card: "summary_large_image", title: "PlayRoom", description },
};

export const viewport: Viewport = {
  themeColor: "#171717",
  // Lets the dock sit above the phone's home bar (env(safe-area-inset-bottom)).
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable)}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <SiteHeader />
        {children}
        {/* Top centre, clear of the dock bubble in the bottom corner. */}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
