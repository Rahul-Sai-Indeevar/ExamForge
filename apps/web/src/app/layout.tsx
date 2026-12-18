import type { Metadata } from "next";
import localFont from "next/font/local";
import { SiteAmbient } from "@/components/site-ambient";
import "./globals.css";

const sans = localFont({
  src: "./fonts/manrope-latin-variable.woff2",
  weight: "200 800",
  variable: "--font-manrope",
  display: "swap",
});

const display = localFont({
  src: "./fonts/sora-latin-variable.woff2",
  weight: "100 800",
  variable: "--font-sora",
  display: "swap",
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "ExamForge — Turn question papers into timed mock tests",
    template: "%s · ExamForge",
  },
  description:
    "Upload a question-paper PDF and get a timed, auto-scored mock test with marks breakdown, retakes, improvement tracking, public tests and leaderboards.",
  keywords: [
    "mock tests",
    "exam practice",
    "PDF to exam",
    "question paper",
    "timed test",
    "leaderboard",
    "study",
  ],
  openGraph: {
    title: "ExamForge — Turn question papers into timed mock tests",
    description:
      "PDF → timed exam → instant score, retakes, public tests and leaderboards. Free-tier foundation, built in public.",
    url: appUrl,
    siteName: "ExamForge",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ExamForge",
    description: "Turn question-paper PDFs into timed, auto-scored mock tests.",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-screen antialiased">
        <SiteAmbient />
        <div className="relative z-10 min-h-screen">{children}</div>
      </body>
    </html>
  );
}
