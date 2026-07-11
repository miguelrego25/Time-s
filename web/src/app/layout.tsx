import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Schedule Builder - Artisan Workforce",
  description:
    "Admin console for intelligent workforce scheduling at Artisan Bakeworks.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} light`}>
      <body className="bg-background text-on-background font-sans text-body-md min-h-screen flex flex-col md:flex-row overflow-hidden antialiased">
        {/* Material Symbols icon font (same sheet the Stitch prototype uses); React hoists it into
            <head>. next/font/google does not support Material Symbols' variation axes, and this is
            the root layout so the sheet loads for every page — the rule below targets the Pages Router. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          precedence="default"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
        />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
