import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/gems")({
  beforeLoad: () => {
    throw redirect({ to: "/subscription", replace: true });
  },
  component: () => null,
});
