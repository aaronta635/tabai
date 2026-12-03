import Link from "next/link";
import { content, localePath, type Locale } from "@/lib/site/content";
import { editorialCopy } from "@/lib/site/editorial-copy";
import { LiftText } from "@/components/site/LiftText";
import { EditorialHoverGlow } from "@/components/site/EditorialHoverGlow";
import { TypingHeadline } from "@/components/site/TypingHeadline";
import { FeatureShowcase } from "@/components/site/FeatureShowcase";
import { EditorialCta } from "@/components/site/EditorialHeader";
import { StudioEntry } from "@/components/site/studio-entry";
import "@/styles/site/editorial-home.css";
import "@/styles/site/editorial-story.css";

export function EditorialHome({ locale = "en" }: { locale?: Locale }) {
  const copy = editorialCopy[locale];
  const site = content[locale];
  return (
    <main id="main" className="para-editorial">
      <EditorialHoverGlow />
      <section className="ed-opening" aria-labelledby="ed-title">
        <div className="ed-wrap ed-opening-content">
          <TypingHeadline
            key={locale}
            locale={locale}
            headline={copy.hero.headline}
            lead={copy.hero.lead}
            endings={copy.hero.endings}
          />
          <p>
            <LiftText text={copy.hero.intro} />
          </p>
          <EditorialCta locale={locale} />
        </div>
      </section>
      <FeatureShowcase locale={locale} />
      <section className="ed-belief ed-wrap" aria-labelledby="ed-belief-title">
        <h2 id="ed-belief-title">
          {copy.belief[0]}
          <br />
          <span>{copy.belief[1]}</span>
        </h2>
      </section>
      <section className="ed-close ed-wrap" aria-labelledby="ed-close-title">
        <h2 id="ed-close-title">{copy.close.title}</h2>
        <EditorialCta locale={locale} />
        <div className="ed-studio-entry">
          <StudioEntry locale={locale} />
        </div>
      </section>
      <footer className="ed-footer ed-wrap">
        <span>© {new Date().getFullYear()} PARA Music</span>
        <nav
          className="ed-footer-links"
          aria-label={site.footer.navigationLabel}
        >
          <Link href={localePath(locale, "/product")} prefetch={false}>
            {copy.footer.explore}
          </Link>
          {site.footer.legal.map(([label, href]) => (
            <Link href={localePath(locale, href)} key={href} prefetch={false}>
              {label}
            </Link>
          ))}
        </nav>
      </footer>
    </main>
  );
}
