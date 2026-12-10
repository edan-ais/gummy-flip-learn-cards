import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { syncWidgets } from "@/lib/widget-sync";
import { supabase } from "@/integrations/supabase/client";
import { useAutoCheckIn } from "@/lib/auto-checkin";
import { AppTabBar, AppTopBar } from "@/components/study/Shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
    return { user: data.user };
  },
  component: Shell,
});

function Shell() {
  const { user } = Route.useRouteContext();
  const { pathname } = useLocation();
  const inClass = pathname.startsWith("/exam/");
  useAutoCheckIn(user.id);
  useEffect(() => {
    syncWidgets();
    const on = () => document.visibilityState === "visible" && syncWidgets();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  const name = String(user.user_metadata?.name ?? user.email ?? "");
  return (
    <>
      {!inClass && !pathname.startsWith("/profile") && !pathname.startsWith("/settings") && !pathname.startsWith("/friends") && <AppTopBar name={name} />}
      <Outlet />
      {!inClass && <AppTabBar />}
    </>
  );
}
