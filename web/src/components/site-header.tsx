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

export async function SiteHeader() {
  const locale = await getLocale();
  const t = messages[locale].header;
  const community = communityCopy[locale];
  const supabase = await createSupabaseServerClient();
  const hasAuthCookie = (await cookies()).getAll().some(({ name }) => name.startsWith("sb-"));
  const { data: { user } = { user: null } } = supabase && hasAuthCookie
    ? await supabase.auth.getUser()
    : { data: { user: null } };
  const admin = isSiteAdmin(user);

  return (
    <header className="site-header">
      <div className="header-topline">
        <span className="header-topline-tagline">{t.tagline}</span>
        <span className="header-topline-motto">{messages[locale].footer.tagline}</span>
        <div className="header-top-actions"><LanguageSwitch locale={locale} label={t.language} /></div>
      </div>
      <div className="header-main">
        <Link className="wordmark" href="/" aria-label="Macro Metals Monitor home">
          <Image className="wordmark-mark" src="/macro-metals-compass.svg" alt="" width={44} height={44} priority />
          <span className="wordmark-name">Macro Metals<br />Monitor</span>
        </Link>
        <nav className="primary-nav" aria-label="Main navigation">
          <Link href="/">{t.latest}</Link>
          <Link href="/gold">{t.gold}</Link>
          <Link href="/silver">{t.silver}</Link>
          <Link href="/copper">{t.copper}</Link>
          <HeaderDropdown label={t.miners} variant="miners">
            <Link href="/miners">{t.minersOverview}</Link>
            <Link href="/miners/gold">{t.goldMiners}</Link>
            <Link href="/miners/silver">{t.silverMiners}</Link>
            <Link href="/miners/copper">{t.copperMiners}</Link>
          </HeaderDropdown>
          <Link href="/oil">{t.oil}</Link>
          <Link href="/geopolitics">{t.geopolitics}</Link>
          <HeaderDropdown label={t.community} variant="community">
            <Link href="/community">{community.articles}</Link>
            <Link href="/community/topics">{t.discussionsTopics}</Link>
            <Link href="/discussions/new">{community.newDiscussion}</Link>
          </HeaderDropdown>
          <Link href="/about">{t.about}</Link>
        </nav>
        <div className="header-actions">
          <form action="/search" className="header-search">
            <label className="sr-only" htmlFor="header-search">{t.searchArticles}</label>
            <input id="header-search" name="q" placeholder={t.search} />
            <button type="submit" aria-label={t.submitSearch}><Search size={16} /></button>
          </form>
          <HeaderDropdown label={user ? t.profile : t.signIn} variant="account" icon={<UserRound size={16} aria-hidden="true" />}>
            {user ? <Link href="/profile">{t.myProfile}</Link> : <Link href="/login">{t.signIn} <ArrowUpRight size={13} aria-hidden="true" /></Link>}
            <Link href="/library">{community.library}</Link>
            <Link href="/write">{messages[locale].profile.writeArticle}</Link>
            {admin && <Link href="/admin">Admin</Link>}
            {user && <form action={signOut}><button type="submit">{t.signOut}</button></form>}
          </HeaderDropdown>
        </div>
      </div>
    </header>
  );
}