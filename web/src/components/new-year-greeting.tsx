"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { NEW_YEAR_END, NEW_YEAR_START } from "@/lib/new-year";

const copy = {
  en: {
    title: "Happy New Year!",
    message: "Wishing you and your loved ones a peaceful, joyful year filled with health, hope, and new possibilities. Thank you for being part of our community.",
  },
  tr: {
    title: "Mutlu yıllar!",
    message: "Size ve sevdiklerinize sağlık, umut ve yeni fırsatlarla dolu, huzurlu ve neşeli bir yıl diliyoruz. Topluluğumuzun bir parçası olduğunuz için teşekkür ederiz.",
  },
  es: {
    title: "¡Feliz Año Nuevo!",
    message: "Te deseamos a ti y a tus seres queridos un año tranquilo y alegre, lleno de salud, esperanza y nuevas oportunidades. Gracias por formar parte de nuestra comunidad.",
  },
} as const;

function useNewYearExpired(now: number) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (now >= NEW_YEAR_END) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, NEW_YEAR_END - Date.now()));
    return () => window.clearTimeout(timer);
  }, [now]);
  return now >= NEW_YEAR_END || expired;
}

export function ExpiringTopSectionParagraph({ now, children }: { now: number; children: ReactNode }) {
  const expired = useNewYearExpired(now);
  return expired ? null : <p>{children}</p>;
}

export function NewYearGreeting({ locale, now }: { locale: Locale; now: number }) {
  const expired = useNewYearExpired(now);
  if (now < NEW_YEAR_START || expired) return null;
  const greeting = copy[locale];
  return <aside className="new-year-greeting content-width" aria-label={greeting.title}>
    <strong>{greeting.title}</strong>
    <p>{greeting.message}</p>
  </aside>;
}
