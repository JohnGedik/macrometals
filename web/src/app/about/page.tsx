import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Compass, Eye, Scale } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { messages } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { localizedAlternates } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = messages[locale].about;
  return {
    title: t.pageTitle,
    description: t.metaDescription,
    alternates: localizedAlternates("/about", locale),
  };
}

export default async function AboutPage() {
  const locale = await getLocale();
  const t = messages[locale].about;
  const principles = [
    { icon: Compass, title: t.mottoLabel, text: t.motto },
    { icon: Eye, title: t.aimLabel, text: t.aim },
    { icon: Scale, title: t.purposeLabel, text: t.purpose },
  ];

  return <main className="about-page">
    <section className="about-hero content-width">
      <div className="about-kicker"><span className="eyebrow">{t.eyebrow}</span><span className="kicker-line" /></div>
      <div className="about-hero-grid">
        <h1>{t.title}</h1>
        <div>
          <p className="about-hero-motto">{t.motto}</p>
          <p>{t.intro}</p>
        </div>
      </div>
      <ArrowDownRight className="about-hero-arrow" size={34} aria-hidden="true" />
    </section>

    <section className="about-principles content-width" aria-label={t.principlesTitle}>
      {principles.map(({ icon: Icon, title, text }, index) => <article key={title}>
        <div className="about-principle-top"><span>0{index + 1}</span><Icon size={21} aria-hidden="true" /></div>
        <h2>{title}</h2>
        <p>{text}</p>
      </article>)}
    </section>

    <section className="about-position">
      <div className="content-width about-position-grid">
        <div>
          <p className="eyebrow eyebrow-light">{t.approachEyebrow}</p>
          <h2>{t.approachTitle}</h2>
        </div>
        <div className="about-approach-copy">
          <p>{t.approachIntro}</p>
          <ul>
            {t.approachItems.map((item: string) => <li key={item}><span aria-hidden="true" />{item}</li>)}
          </ul>
        </div>
      </div>
    </section>

    <section className="about-standards content-width">
      <div>
        <p className="eyebrow">{t.notEyebrow}</p>
        <h2>{t.notTitle}</h2>
      </div>
      <div className="about-standards-copy">
        <p>{t.notBody}</p>
        <p className="about-disclaimer">{t.disclaimer}</p>
      </div>
    </section>

    <section className="about-editor content-width">
      <Avatar name={t.authorName} imageUrl="https://media.licdn.com/dms/image/v2/C4E03AQHFoEG0dfG9Lw/profile-displayphoto-shrink_200_200/profile-displayphoto-shrink_200_200/0/1526258785709?e=2147483647&v=beta&t=pMQYFgzmagFklTKZ-Qv-tMQeXcYY4-ufFxcDlQmve2Y" size="large" />
      <div className="about-editor-copy">
        <p className="eyebrow">{t.authorEyebrow}</p>
        <h2>{t.authorName}</h2>
        <p>{t.authorBio}</p>
        <dl>
          <div><dt>{t.authorFocusLabel}</dt><dd>{t.authorFocus}</dd></div>
          <div><dt>{t.authorBackgroundLabel}</dt><dd>{t.authorBackground}</dd></div>
          <div><dt>{t.authorLanguagesLabel}</dt><dd>{t.authorLanguages}</dd></div>
        </dl>
        <a href="https://www.linkedin.com/in/johngedik/" target="_blank" rel="noreferrer">
          {t.authorLinkedIn} <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </section>

    <section className="about-closing content-width">
      <div>
        <p className="eyebrow">{t.audienceEyebrow}</p>
        <h2>{t.audienceTitle}</h2>
        <p>{t.audienceBody}</p>
      </div>
      <div className="about-closing-actions">
        <Link href="/">{t.explore} <ArrowUpRight size={16} aria-hidden="true" /></Link>
        <Link href="/author/ufuk-Gedikoglu">{t.meetAuthor} <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
    </section>
  </main>;
}
