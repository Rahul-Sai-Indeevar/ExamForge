import type { Metadata } from "next";
import localFont from "next/font/local";
import { InteractiveEffects } from "@/components/interactive-effects";
import { PwaRegistration } from "@/components/pwa-registration";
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

const editorial = localFont({
  src: "./fonts/instrument-serif-italic-latin.woff2",
  weight: "400",
  style: "italic",
  variable: "--font-instrument-serif",
  display: "swap",
});

const themeInitScript = `(function(){try{var t=localStorage.getItem("examforge:theme");if(t!=="light"&&t!=="dark"){t="dark";}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme="dark";}})();`;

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
  applicationName: "ExamForge",
  appleWebApp: {
    capable: true,
    title: "ExamForge",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${sans.variable} ${display.variable} ${editorial.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <SiteAmbient />
        <InteractiveEffects />
        <PwaRegistration />
        <div className="relative z-10 min-h-screen">{children}</div>
      </body>
    </html>
  );
}
