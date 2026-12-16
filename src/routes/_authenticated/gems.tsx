import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/gems")({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: "/subscription", replace: true });
  },
  component: () => null,
});
