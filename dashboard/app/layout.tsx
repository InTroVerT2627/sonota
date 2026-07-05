/**
 * dashboard/app/layout.tsx
 *
 * Root layout. Loads the Google Fonts, global CSS, and wraps all pages.
 * Uses Next.js 16 metadata API for SEO.
 */

import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mock-Grid — Local API Sandbox",
  description:
    "Record real third-party API traffic once, replay it deterministically. Test multi-agent LLM workflows for $0 and without rate limits.",
  keywords: ["mock", "api", "testing", "llm", "agent", "sandbox", "record", "replay"],
  authors: [{ name: "Mock-Grid" }],
};

export const viewport: Viewport = {
  themeColor: "#080b14",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="app-shell">{children}</body>
    </html>
  );
}
