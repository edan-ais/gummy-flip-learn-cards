import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import compositionCss from "../composition.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { PlayerProvider } from "@/lib/player";
import { MiniPlayer, WebTopBar } from "@/components/study/Shell";
import { StudySplash } from "@/components/study/BrandLogo";
import { SettingsProvider } from "@/lib/settings";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { BrainBucksDialog } from "@/components/study/BrainBucksDialog";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="page-title">404</h1>
        <p className="mt-2 text-sm text-muted-foreground">This page doesn't exist.</p>
        <Link to="/" className="gummy-btn mt-6" data-variant="primary">
          Go home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">Something went wrong. Try again.</p>
        <button
          className="gummy-btn mt-6"
          data-variant="primary"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try again
        </button>
      </div>
    </div>
  );
}

// Set to true the day the App Store listing is live, so the banner links to the store instead of the web app.
const APP_STORE_LIVE = false;
const APP_STORE_URL = "https://apps.apple.com/app/id6841794726";

const BANNER_CSS = `
.get-app-banner{position:sticky;top:0;z-index:70;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;padding:8px 14px;background:#5b3fd0;color:#fff;font-family:Lexend,system-ui,sans-serif;font-size:14px;font-weight:600;text-align:center}
.get-app-banner img{width:28px;height:28px;border-radius:8px}
.get-app-banner a{display:inline-flex;align-items:center;min-height:32px;padding:0 14px;border-radius:999px;background:#fff;color:#5b3fd0;font-weight:800;text-decoration:none}
html.is-native .get-app-banner{display:none}
html:has(.ob-root) .get-app-banner{display:none}
html:has(.ob-root){--banner-h:0px}
`;

/** Pinned to the top of the website at all times (never inside the installed apps). */
function GetAppBanner() {
  return (
    <div className="get-app-banner" role="region" aria-label="Get the StudyLamb app">
      <img src="/apple-touch-icon.png" alt="" width={28} height={28} />
      {APP_STORE_LIVE ? (
        <>
          <span>Get the free StudyLamb app</span>
          <a href={APP_STORE_URL}>Download on the App Store</a>
        </>
      ) : (
        <>
          <span>The StudyLamb app is coming to the App Store</span>
          <a href="/onboarding">Start on the web</a>
        </>
      )}
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "StudyLamb" },
      { name: "theme-color", content: "#F2F6FA" },
      { title: "StudyLamb" },
      { name: "description", content: "Your classes, flashcards, podcasts and exam practice with StudyLamb." },
      { property: "og:title", content: "StudyLamb" },
      { property: "og:description", content: "Recall it. Draw it. Hear it." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "https://studylamb.waiwiser.com/" },
      { property: "og:image", content: "https://studylamb.waiwiser.com/1-share-lamby.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Professor Lamby, the StudyLamb mascot, waving" },
      { property: "og:video", content: "https://studylamb.waiwiser.com/2-share-lamby.mp4" },
      { property: "og:video:secure_url", content: "https://studylamb.waiwiser.com/2-share-lamby.mp4" },
      { property: "og:video:type", content: "video/mp4" },
      { property: "og:video:width", content: "1200" },
      { property: "og:video:height", content: "630" },
      { name: "twitter:image", content: "https://studylamb.waiwiser.com/1-share-lamby.jpg" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: compositionCss },
      { rel: "preload", as: "image", href: "/lamby/standing-think.webp" },
      { rel: "preload", as: "image", href: "/lamby/avatar.webp" },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
    ],
    // Paint Lamby on lavender from the very first byte of HTML (inline, no stylesheet or JS wait), so the app never shows blank purple while loading.
    styles: [
      { children: BANNER_CSS },
      { children: "html{background:#cbb1fb}body::before{content:'';position:fixed;inset:0;z-index:-1;background:#cbb1fb url(/lamby/standing-think.webp) center/min(64vw,300px) auto no-repeat}" },
    ],
    // Load the font without blocking the first paint (it used to hold the whole page until Google Fonts answered).
    scripts: [
      { children: "try{var c=window.Capacitor;if(c&&c.isNativePlatform&&c.isNativePlatform())document.documentElement.classList.add('is-native')}catch(e){}" },
      { children: "(function(){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700&display=swap';document.head.appendChild(l);})();" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  pendingComponent: StudySplash,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const { pathname } = useLocation();
  useEffect(() => {
    // A friend's invite link: remember who invited us until we are signed in.
    const j = new URLSearchParams(window.location.search).get("join");
    if (j && /^[0-9a-f-]{36}$/i.test(j)) localStorage.setItem("sl_join", j);
  }, []);
  useEffect(() => {
    // Same color means the same thing everywhere: blue = learn, red = quiz & recall.
    document.documentElement.dataset.section = /\/(memorize|practice|sample-exam)/.test(pathname) ? "quiz" : "learn";
  }, [pathname]);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <PlayerProvider>
          <GetAppBanner />
          <div className="app-frame">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-bold focus:text-foreground focus:shadow-lg focus:outline focus:outline-2 focus:outline-offset-2"
              onClick={(e) => {
                e.preventDefault();
                const mains = Array.from(document.querySelectorAll<HTMLElement>("main"));
                const main = mains.find((m) => m.offsetParent !== null || m.getClientRects().length > 0) ?? mains[0];
                if (main) {
                  main.id = "main-content";
                  main.setAttribute("tabindex", "-1");
                  const banner = document.querySelector<HTMLElement>(".get-app-banner");
                  const bh = banner && getComputedStyle(banner).display !== "none" ? banner.getBoundingClientRect().height : 0;
                  main.style.scrollMarginTop = `${Math.ceil(bh) + 8}px`;
                  main.focus({ preventScroll: true });
                  main.scrollIntoView({ block: "start" });
                }
              }}
            >
              Skip to main content
            </a>
            <WebTopBar />
            <Outlet />
            <MiniPlayer />
          </div>
          <BrainBucksDialog />
          <Toaster position="top-center" offset={{ top: "calc(env(safe-area-inset-top) + 76px)" }} mobileOffset={{ top: "calc(env(safe-area-inset-top) + 76px)" }} />
        </PlayerProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
