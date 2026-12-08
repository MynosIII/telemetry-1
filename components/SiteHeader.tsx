import Link from "next/link";
import { LiveLink, SiteNav, SiteSubNav } from "@/components/SiteNav";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { getLang } from "@/lib/server-i18n";
import { HeaderAutoHide } from "@/components/HeaderAutoHide";
import { AccountButton } from "@/components/account/AccountButton";

export async function SiteHeader() {
  const lang = await getLang();
  
  return (
    <>
    <a className="skip-link" href="#contenido">{lang === "en" ? "Skip to content" : "Saltar al contenido"}</a>
    <header className="site-header">
      <Link className="brand" href="/" aria-label={lang === "en" ? "Telemetry One, home" : "Telemetry One, inicio"}>
        <img className="brand-logo" src="/logo-mark.svg" alt="" width={43} height={35} />
        <span className="brand-copy">TELEMETRY <b>ONE</b></span>
      </Link>
      <SiteNav lang={lang} />
      <div className="header-actions">
        <LanguageSwitcher lang={lang} />
        <LiveLink lang={lang} />
        <AccountButton lang={lang} />
      </div>
    </header>
    <HeaderAutoHide />
    <SiteSubNav lang={lang} />
    <span id="contenido" tabIndex={-1} className="skip-target" />
    </>
  );
}
