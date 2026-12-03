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
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
    ],
    // Load the font without blocking the first paint (it used to hold the whole page until Google Fonts answered).
    scripts: [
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
          <div className="app-frame">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-bold focus:text-foreground focus:shadow-lg focus:outline focus:outline-2 focus:outline-offset-2"
              onClick={(e) => {
                e.preventDefault();
                const main = document.querySelector("main");
                if (main instanceof HTMLElement) {
                  main.setAttribute("tabindex", "-1");
                  main.focus();
                }
              }}
            >
              Skip to main content
            </a>
            <WebTopBar />
            <Outlet />
            {pathname !== "/" && !pathname.startsWith("/onboarding") && <footer className="px-4 pt-2 text-center text-xs text-muted-foreground" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 96px)" }}>
              <Link to="/privacy" className="underline underline-offset-2">Privacy</Link>
              {" · "}
              <Link to="/terms" className="underline underline-offset-2">Terms</Link>
              {" · "}
              <Link to="/support" className="underline underline-offset-2">Support</Link>
              {" · "}
              <Link to="/accessibility" className="underline underline-offset-2">
                Accessibility
              </Link>
            </footer>}
            <MiniPlayer />
          </div>
          <BrainBucksDialog />
          <Toaster position="top-center" />
        </PlayerProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
