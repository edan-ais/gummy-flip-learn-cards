import { createFileRoute, redirect } from "@tanstack/react-router";

// Scripts are now the "Memorization" choice on Add materials; the old address still lands there.
export const Route = createFileRoute("/_authenticated/scripts/new")({
  staticData: { sitemap: false },
  beforeLoad: () => { throw redirect({ to: "/exams/new", search: { kind: "memorize" }, replace: true }); },
});
