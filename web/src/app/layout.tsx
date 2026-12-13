import type { Metadata } from "next";
import { DM_Sans, DM_Serif_Display } from "next/font/google";
import { getLocale } from "@/lib/locale";
import { getSiteUrl } from "@/lib/seo";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const sans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const display = DM_Serif_Display({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const isTurkish = locale === "tr";
  const isSpanish = locale === "es";

  return {
    metadataBase: new URL(getSiteUrl()),
    title: {
      default: isTurkish
        ? "Macro Metals Monitor | Piyasanın sinyallerini okuyun"
        : isSpanish
          ? "Macro Metals Monitor | Lee la señal"
          : "Macro Metals Monitor | Read the signal",
      template: "%s | Macro Metals Monitor",
    },
    description: isTurkish
      ? "Altın, gümüş, petrol ve aralarındaki ilişkiler üzerinden bağımsız makroekonomi analizleri."
      : isSpanish
        ? "Análisis macro independiente sobre oro, plata, petróleo y las relaciones entre ellos."
        : "Independent macro analysis through gold, silver, oil, and the relationships between them.",
    openGraph: {
      siteName: "Macro Metals Monitor",
      type: "website",
      locale: isSpanish ? "es_ES" : isTurkish ? "tr_TR" : "en_US",
      alternateLocale: isSpanish ? ["en_US", "tr_TR"] : isTurkish ? ["en_US", "es_ES"] : ["tr_TR", "es_ES"],
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Macro Metals Monitor" }],
    },
    twitter: {
      card: "summary_large_image",
      images: ["/opengraph-image"],
    },
    icons: {
      icon: "/macro-metals-compass.svg",
      apple: "/macro-metals-compass.svg",
    },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${sans.variable} ${display.variable}`}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
