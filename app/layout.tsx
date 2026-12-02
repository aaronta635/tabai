import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { I18nProvider, getLocale } from "@/lib/i18n";
import { getTheme } from "@/lib/theme";
import { content, type Locale } from "@/lib/site/content";
import "./globals.css";
import "@/styles/app/application.css";
import "@/styles/app/studio.css";

const mono = JetBrains_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-jetbrains",
});

const headline = localFont({
  src: "../public/fonts/PlusJakartaSans-wght.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-serif",
});

const body = localFont({
  src: [
    { path: "../public/fonts/BeVietnamPro-Regular.woff2", weight: "400", style: "normal" },
    { path: "../public/fonts/BeVietnamPro-Medium.woff2", weight: "500", style: "normal" },
    { path: "../public/fonts/BeVietnamPro-SemiBold.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  variable: "--font-inter",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;
  return {
    title: content[locale].metadata.title,
    description: content[locale].metadata.description,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const theme = await getTheme();
  return (
    <html
      lang={locale}
      data-theme={theme}
      className={`${headline.variable} ${body.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
