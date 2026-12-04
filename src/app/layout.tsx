import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "oneSEVEN Employee BGV", template: "%s · oneSEVEN Employee BGV" },
  description: "oneSEVEN Technologies – AI-first business software",
  // The app sits behind a login; keep it out of search engines.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
