"use client";

import { useExitContent } from "@/components/ui/use-exit-content";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useState, useRef, useId } from "react";
import { BrandMark } from "@/components/landing/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { AvatarMark } from "@/components/profile/avatar-mark";
import { StudioTour, type TourCopy } from "@/components/studio/studio-tour";
import { createBrowserSupabase } from "@/lib/supabase/client";

import { ParaIcon, type ParaIconName } from "@/components/ui/para-icon";
import { API_WAIT_MS } from "@/lib/constants";
import { isPracticeSessionPath } from "@/lib/practice";
import { fetchWithServiceWait } from "@/lib/service-wait";

export type NavItem = {
  href: string;
  label: string;
  exact?: boolean;
  icon?: ParaIconName;
};
export type MenuLink = { href: string; label: string };

const ActiveClassContext = createContext<(name: string | null) => void>(() => {});

function SignOutControl({ action, label }: { action: () => Promise<void>; label: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className="studio-signout"
      disabled={pending}
      onClick={() => {
        setPending(true);
        sessionStorage.removeItem("howl0-session-bound");
        void (async () => {
          try {
            await createBrowserSupabase().auth.signOut({ scope: "local" });
          } catch {
            // The server action still expires the cookies.
          }
          await action();
        })();
      }}
    >
      {label}
    </button>
  );
}

export function ActiveClass({ name }: { name: string }) {
  const setName = useContext(ActiveClassContext);
  useEffect(() => {
    setName(name);
    return () => setName(null);
  }, [name, setName]);
  return null;
}

function StudioSearch({ action, placeholder, student = false }: { action: string; placeholder: string; student?: boolean }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const searchQuery = params.get("q") ?? "";
  return (
    <form action={action} className="studio-search" method="get">
      {student ? <ParaIcon name="search" /> : null}
      <input
        key={`${pathname}:${searchQuery}`}
        name="q"
        defaultValue={searchQuery}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field"
      />
    </form>
  );
}

/**
 * Shared shell; student presentation and dialog behaviour are explicitly opted in.
 */
export function StudioShell({
  name,
  avatarSrc,
  theme,
  variant,
  home,
  kicker,
  items,
  menuLinks,
  signOutAction,
  search,
  tour,
  tourSeen = true,
  labels,
  children,
}: {
  name: string;
  avatarSrc?: string | null;
  theme?: "light" | "dark";
  variant?: "student" | "teacher";
  home: string;
  kicker: string;
  items: NavItem[];
  menuLinks: MenuLink[];
  signOutAction: () => Promise<void>;
  search?: { action: string; placeholder: string };
  tour?: TourCopy;
  tourSeen?: boolean;
  labels: {
    signOut: string;
    menu: string;
    close: string;
    themeOn: string;
    themeOff: string;
  };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [railOpen, setRailOpen] = useState(false);
  const [menuReady, setMenuReady] = useState(false);
  const lastPath = useRef(pathname);
  const [activeClass, setActiveClass] = useState<string | null>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const drawerId = useId();
  const drawerVisible = useExitContent(railOpen ? true : null);

  useEffect(() => {
    if (!variant || !railOpen) return;
    const drawer = drawerRef.current;
    const content = contentRef.current;
    const overflow = document.body.style.overflow;
    const wasInert = content?.inert ?? false;
    if (content) content.inert = true;
    document.body.style.overflow = "hidden";
    drawer?.querySelector<HTMLButtonElement>("button")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setRailOpen(false);
      if (event.key !== "Tab" || !drawer) return;
      const targets = Array.from(drawer.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled)')).filter((node) => node.getClientRects().length);
      const first = targets[0];
      const last = targets[targets.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if (desktop.matches) setRailOpen(false); };
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onResize);
    return () => {
      if (content) content.inert = wasInert;
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onResize);
      menuRef.current?.focus();
    };
  }, [railOpen, variant]);


  useEffect(() => {
    setMenuReady(true);
    if (lastPath.current !== pathname) setRailOpen(false);
    lastPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (sessionStorage.getItem("howl0-session-bound")) return;
    sessionStorage.setItem("howl0-session-bound", "1");
    void fetchWithServiceWait("/api/session", { method: "POST" }, API_WAIT_MS).catch(() => undefined);
  }, []);

  const here = pathname.replace(/^\/(vi|en)(?=\/|$)/, "") || "/";
  const practiceSession = isPracticeSessionPath(pathname);

  function active(href: string, exact?: boolean) {
    if (exact) return here === href;
    return here === href || here.startsWith(`${href}/`);
  }

  const profile = menuLinks[0];

  if (practiceSession) {
    return (
      <ActiveClassContext.Provider value={setActiveClass}>
        <div className={`para-rd studio-shell practice-session-root${Boolean(variant) ? ` student-ui${variant === "teacher" ? " teacher-ui" : ""}` : ""}`}>
          {children}
        </div>
      </ActiveClassContext.Provider>
    );
  }

  const rail = (
    <div className="studio-rail-inner flex h-full flex-col px-3 pb-4 pt-4">
      <div className="studio-rail-brand mb-5 px-2">
        <Link href={home} className="inline-flex" aria-label="PARA">
          <BrandMark />
        </Link>
        <p className="studio-kicker">{kicker}</p>
        {activeClass ? <p className="studio-active-class">{activeClass}</p> : null}
      </div>
      <nav className="flex flex-1 flex-col gap-0.5">
        {items.map((item) => {
          const on = active(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              aria-current={on ? "page" : undefined}
              className="studio-nav-link"
              data-tour={item.href}
            >
              {Boolean(variant) && item.icon ? <ParaIcon name={item.icon} /> : null}
              <span className="min-w-0 flex-1">{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="studio-rail-foot">
        {theme ? (
          <ThemeToggle className="studio-theme" theme={theme} labels={{ on: labels.themeOn, off: labels.themeOff }} />
        ) : null}
        {profile ? (
          <Link href={profile.href} className="studio-profile" data-tour={profile.href}>
            <AvatarMark name={name} src={avatarSrc} />
            <span className="min-w-0">
              <span className="studio-profile-name block truncate">{name}</span>
              <span className="block truncate text-xs text-ink-soft">{profile.label}</span>
            </span>
          </Link>
        ) : (
          <p className="studio-profile-name px-1">{name}</p>
        )}
        <SignOutControl action={signOutAction} label={labels.signOut} />
      </div>
    </div>
  );

  return (
    <ActiveClassContext.Provider value={setActiveClass}>
    <div className={`para-rd studio-shell flex min-h-dvh${Boolean(variant) ? ` student-ui${variant === "teacher" ? " teacher-ui" : ""}` : ""}`}>
      <aside className="studio-rail studio-desktop-rail hidden shrink-0 lg:block">{rail}</aside>

      {drawerVisible ? (
        <div inert={!railOpen} aria-hidden={!railOpen || undefined} data-closing={!railOpen || undefined} className="fixed inset-0 z-50 lg:hidden" role={railOpen && variant ? "dialog" : undefined} aria-modal={Boolean(variant) ? true : undefined} aria-label={Boolean(variant) ? labels.menu : undefined}>
          <button
            type="button"
            className={`absolute inset-0 bg-void/40${Boolean(variant) ? " student-nav-backdrop" : ""}`}
            tabIndex={-1}
            aria-label={labels.close}
            onClick={() => setRailOpen(false)}
          />
          <aside ref={drawerRef} id={drawerId} className="studio-rail relative h-full w-64 max-w-[80vw]">
            <div className="flex justify-end px-3 pt-3">
              <button type="button" className="studio-signout" onClick={() => setRailOpen(false)}>
                {Boolean(variant) ? <ParaIcon name="close" /> : null}
                {labels.close}
              </button>
            </div>
            {rail}
          </aside>
        </div>
      ) : null}

      <div ref={contentRef} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="studio-mobile-bar lg:hidden">
          <button ref={menuRef} type="button" disabled={!menuReady} className="studio-menu" aria-label={labels.menu} aria-expanded={Boolean(variant) ? railOpen : undefined} aria-controls={Boolean(variant) && railOpen ? drawerId : undefined} onClick={() => setRailOpen(true)}>
            {Boolean(variant) ? <ParaIcon name="menu" /> : "☰"}
          </button>
          <Link href={home} aria-label="PARA">
            <BrandMark compact />
          </Link>
          <span className="studio-mobile-location">{items.find((item) => active(item.href, item.exact))?.label}</span>
        </div>
        <main className="min-w-0 flex-1">
          <div className="studio-main px-4 py-6 lg:px-8 lg:py-7">
            {search ? (
              <Suspense
                fallback={
                  <form action={search.action} className="studio-search" method="get">
                    {Boolean(variant) ? <ParaIcon name="search" /> : null}
                    <input name="q" placeholder={search.placeholder} aria-label={search.placeholder} className="field" />
                  </form>
                }
              >
                <StudioSearch action={search.action} placeholder={search.placeholder} student={Boolean(variant)} />
              </Suspense>
            ) : null}
            {children}
          </div>
        </main>
      </div>
      {tour ? <StudioTour tour={tour} seen={tourSeen} /> : null}
    </div>
    </ActiveClassContext.Provider>
  );
}
