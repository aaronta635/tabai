import "@/styles/site/para.css";
import { headers } from "next/headers";
import { BrandMark } from "@/components/landing/brand-mark";
import { RETURN_PATH_HEADER } from "@/lib/return-path";
import { isProductPath } from "@/lib/sites";
import { SiteFrame } from "@/components/site/site-frame";
import { getLocale } from "@/lib/i18n";
import { content, homeHref, type Locale } from "@/lib/site/content";

export async function generateMetadata() {
  const locale = (await getLocale()) as Locale;
  return { title: `${content[locale].notFound.metadataTitle} — PARA` };
}

export default async function NotFound() {
  const locale = (await getLocale()) as Locale;
  const page = content[locale].notFound;
  const requestedPath = (await headers()).get(RETURN_PATH_HEADER)?.split("?")[0];
  if (requestedPath && isProductPath(requestedPath)) {
    return (
      <section className="para-rd rd-public-entry rd-unavailable" aria-labelledby="unavailable-title">
        <div className="rd-entry-sheet space-y-4">
          <BrandMark />
          <p className="page-meta">{page.eyebrow}</p>
          <h1 id="unavailable-title">{page.title}</h1>
          <p>{page.intro}</p>
          <a className="btn btn-quiet" href={homeHref(locale)}>{page.home}</a>
        </div>
      </section>
    );
  }
  return (
    <SiteFrame locale={locale}>
      <main id="main">
        <header className="page-hero page-hero-light surface-noise not-found-hero" aria-labelledby="page-title">
          <div className="wrap page-hero-grid">
            <div className="page-hero-copy">
              <p className="eyebrow">{page.eyebrow}</p>
              <h1 id="page-title">{page.title}</h1>
              <p>{page.intro}</p>
              <p>
                <a className="text-link" href={homeHref(locale)}>
                  {page.home}
                </a>
              </p>
            </div>
          </div>
        </header>
      </main>
    </SiteFrame>
  );
}
