import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { JsonLd } from "@/components/json-ld";
import { getLocale } from "@/lib/locale";
import { absoluteUrl, localePath } from "@/lib/seo";
import { LocaleDocument } from "@/components/locale-document";

export default async function RootTemplate({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const organization = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": absoluteUrl("/#organization"),
        name: "Macro Metals Monitor",
        url: absoluteUrl(localePath("/", locale)),
        logo: absoluteUrl("/macro-metals-compass.svg"),
      },
      {
        "@type": "WebSite",
        "@id": absoluteUrl("/#website"),
        url: absoluteUrl(localePath("/", locale)),
        name: "Macro Metals Monitor",
        publisher: { "@id": absoluteUrl("/#organization") },
        inLanguage: locale,
      },
    ],
  };

  return (
    <>
      <LocaleDocument locale={locale} />
      <JsonLd value={organization} />
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </>
  );
}
