import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Search, UserRound } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import { LanguageSwitch } from "@/components/language-switch";
import { HeaderDropdown } from "@/components/header-dropdown";
import { communityCopy } from "@/lib/community-copy";
import { messages } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { isSiteAdmin } from "@/lib/admin";
import { cookies } from "next/headers";
import { localePath } from "@/lib/seo";

export async function SiteHeader() {
  const locale = await getLocale();
  const t = messages[locale].header;
  const community = communityCopy[locale];
  const supabase = await createSupabaseServerClient();
  const hasAuthCookie = (await cookies()).getAll().some(({ name }) => name.startsWith("sb-"));
  const claimsResult = supabase && hasAuthCookie ? await supabase.auth.getClaims() : null;
  if (claimsResult?.error && claimsResult.error.name !== "AuthSessionMissingError") {
    console.error("Could not verify header session", claimsResult.error.message);
  }
  const claims = claimsResult?.data?.claims;
  const user = claims?.sub ? { email: typeof claims.email === "string" ? claims.email : undefined } : null;
  const admin = isSiteAdmin(user);
  const path = (value: string) => localePath(value, locale);

  return (
    <header className="site-header">
      <div className="header-topline">
        <span className="header-topline-tagline">{t.tagline}</span>
        <span className="header-topline-motto">{messages[locale].footer.tagline}</span>
        <div className="header-top-actions"><LanguageSwitch locale={locale} label={t.language} /></div>
      </div>
      <div className="header-main">
        <Link className="wordmark" href={path("/")} aria-label="Macro Metals Monitor home">
          <Image className="wordmark-mark" src="/macro-metals-compass.svg" alt="" width={44} height={44} priority />
          <span className="wordmark-name">Macro Metals<br />Monitor</span>
        </Link>
        <nav className="primary-nav" aria-label="Main navigation">
          <Link href={path("/")}>{t.latest}</Link>
          <Link href={path("/gold")}>{t.gold}</Link>
          <Link href={path("/silver")}>{t.silver}</Link>
          <Link href={path("/copper")}>{t.copper}</Link>
          <HeaderDropdown label={t.miners} variant="miners">
            <Link href={path("/miners")}>{t.minersOverview}</Link>
            <Link href={path("/miners/gold")}>{t.goldMiners}</Link>
            <Link href={path("/miners/silver")}>{t.silverMiners}</Link>
            <Link href={path("/miners/copper")}>{t.copperMiners}</Link>
          </HeaderDropdown>
          <Link href={path("/oil")}>{t.oil}</Link>
          <Link href={path("/usd")}>{t.usd}</Link>
          <Link href={path("/geopolitics")}>{t.geopolitics}</Link>
          <HeaderDropdown label={t.community} variant="community">
            <Link href={path("/community")}>{community.articles}</Link>
            <Link href={path("/community/topics")}>{t.discussionsTopics}</Link>
            <Link href={path("/discussions/new")}>{community.newDiscussion}</Link>
          </HeaderDropdown>
          <Link href={path("/about")}>{t.about}</Link>
        </nav>
        <div className="header-actions">
          <form action="/search" className="header-search">
            <label className="sr-only" htmlFor="header-search">{t.searchArticles}</label>
            <input id="header-search" name="q" placeholder={t.search} />
            <button type="submit" aria-label={t.submitSearch}><Search size={16} /></button>
          </form>
          <HeaderDropdown label={user ? t.profile : t.signIn} variant="account" icon={<UserRound size={16} aria-hidden="true" />}>
            {user ? <Link href={path("/profile")}>{t.myProfile}</Link> : <Link href={path("/login")}>{t.signIn} <ArrowUpRight size={13} aria-hidden="true" /></Link>}
            <Link href={path("/library")}>{community.library}</Link>
            <Link href={path("/write")}>{messages[locale].profile.writeArticle}</Link>
            {admin && <Link href="/admin">Admin</Link>}
            {user && <form action={signOut}><button type="submit">{t.signOut}</button></form>}
          </HeaderDropdown>
        </div>
      </div>
    </header>
  );
}