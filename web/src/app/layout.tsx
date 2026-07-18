import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { ptPT } from "@clerk/localizations";
import { Toaster } from "sonner";

import { I18nProvider } from "@/lib/i18n/I18nProvider";
import { getT } from "@/lib/i18n/server";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Schedule Builder - Artisan Workforce",
  description:
    "Admin console for intelligent workforce scheduling at Artisan Bakeworks.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { locale } = await getT();

  return (
    <html lang={locale} className={`${inter.variable} light`}>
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
        <I18nProvider locale={locale}>
          <ClerkProvider afterSignOutUrl="/sign-in" localization={locale === "pt-PT" ? ptPT : undefined}>
            {children}
          </ClerkProvider>
        </I18nProvider>
        {/* Global toast host (Phase 6.1). The app is forced light (see <html>),
            so pin the toasts to light too. top-center keeps them clear of the
            grid's bottom-right "Saving…" pill and the mobile bottom nav bar. */}
        <Toaster theme="light" richColors closeButton position="top-center" />
      </body>
    </html>
  );
}
